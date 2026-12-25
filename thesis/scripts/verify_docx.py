#!/usr/bin/env python3
"""Independent OOXML and content verification suite for Bao_cao_Do_an_Tot_nghiep_Plumora.docx."""

from __future__ import annotations

import pathlib
import re
import xml.etree.ElementTree as ET
import zipfile

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
DOCX_PATH = ROOT_DIR / "Bao_cao_Do_an_Tot_nghiep_Plumora.docx"

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
PIC_NS = "http://schemas.openxmlformats.org/drawingml/2006/picture"
REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships"


def main() -> None:
    assert DOCX_PATH.is_file(), f"Missing output file: {DOCX_PATH}"
    size_bytes = DOCX_PATH.stat().st_size
    assert size_bytes > 5_000_000, f"DOCX suspiciously small: {size_bytes} bytes"

    with zipfile.ZipFile(DOCX_PATH, "r") as zf:
        bad_member = zf.testzip()
        assert bad_member is None, f"Corrupt ZIP entry: {bad_member}"

        names = set(zf.namelist())
        required_parts = {
            "[Content_Types].xml",
            "_rels/.rels",
            "word/document.xml",
            "word/styles.xml",
            "word/settings.xml",
            "word/header1.xml",
            "word/footer1.xml",
            "word/footer2.xml",
            "word/_rels/document.xml.rels",
        }
        missing = required_parts - names
        assert not missing, f"Missing OOXML parts: {missing}"

        # 1. XML well-formedness for every XML/.rels part
        parsed_xml: dict[str, ET.Element] = {}
        for name in sorted(names):
            if name.endswith(".xml") or name.endswith(".rels"):
                parsed_xml[name] = ET.fromstring(zf.read(name))

        # 2. Settings check
        settings_root = parsed_xml["word/settings.xml"]
        upd = settings_root.find(f"{{{W_NS}}}updateFields")
        assert upd is not None and upd.attrib.get(f"{{{W_NS}}}val") == "true", "Missing updateFields=true"

        # 3. Relationships & Media integrity
        doc_rels = parsed_xml["word/_rels/document.xml.rels"]
        rel_map: dict[str, str] = {}
        for rel in doc_rels.findall(f"{{{REL_NS}}}Relationship"):
            rid = rel.attrib["Id"]
            tgt = rel.attrib["Target"]
            rel_map[rid] = tgt
            zip_tgt = f"word/{tgt}"
            assert zip_tgt in names, f"Broken relationship target: {zip_tgt}"

        media_entries = sorted(n for n in names if n.startswith("word/media/"))
        assert len(media_entries) == 53, f"Expected 53 embedded images, found {len(media_entries)}"
        for m in media_entries:
            raw = zf.read(m)
            assert raw[:8] == b"\x89PNG\r\n\x1a\n", f"Invalid PNG in ZIP: {m}"
            assert len(raw) > 10240, f"Embedded PNG too small: {m} ({len(raw)})"

        doc_root = parsed_xml["word/document.xml"]

        # 4. Verify all r:embed & r:id resolve cleanly
        for el in doc_root.iter():
            for attr_key in (f"{{{R_NS}}}embed", f"{{{R_NS}}}id"):
                if attr_key in el.attrib:
                    rid = el.attrib[attr_key]
                    assert rid in rel_map, f"Unresolved relationship ID in document.xml: {rid}"

        # 5. Unique DrawingML IDs (critical for Word stability)
        docpr_ids = [el.attrib["id"] for el in doc_root.findall(f".//{{{WP_NS}}}docPr")]
        assert len(docpr_ids) == 53, f"Expected 53 wp:docPr elements, got {len(docpr_ids)}"
        assert len(set(docpr_ids)) == 53, "Duplicate wp:docPr/@id detected"

        cnvpr_ids = [el.attrib["id"] for el in doc_root.findall(f".//{{{PIC_NS}}}cNvPr")]
        assert len(cnvpr_ids) == 53, f"Expected 53 pic:cNvPr elements, got {len(cnvpr_ids)}"
        assert len(set(cnvpr_ids)) == 53, "Duplicate pic:cNvPr/@id detected"

        # 6. Verify extents fit inside section orientation bounds
        extents = doc_root.findall(f".//{{{WP_NS}}}extent")
        assert len(extents) == 53
        for ext in extents:
            cx = int(ext.attrib["cx"])
            cy = int(ext.attrib["cy"])
            assert 0 < cx <= 8_820_000, f"Image width out of bounds: {cx}"
            assert 0 < cy <= 6_660_000, f"Image height out of bounds: {cy}"

        # 7. Section layout & page numbering checks
        sect_prs = doc_root.findall(f".//{{{W_NS}}}sectPr")
        landscape_sects = []
        pg_borders_count = 0
        roman_starts = 0
        arabic_starts = 0
        for sp in sect_prs:
            pgsz = sp.find(f"{{{W_NS}}}pgSz")
            assert pgsz is not None
            if pgsz.attrib.get(f"{{{W_NS}}}orient") == "landscape":
                landscape_sects.append(sp)
                assert pgsz.attrib.get(f"{{{W_NS}}}w") == "16838"
                assert pgsz.attrib.get(f"{{{W_NS}}}h") == "11906"
            if sp.find(f"{{{W_NS}}}pgBorders") is not None:
                pg_borders_count += 1
            pgnum = sp.find(f"{{{W_NS}}}pgNumType")
            if pgnum is not None:
                fmt = pgnum.attrib.get(f"{{{W_NS}}}fmt")
                st = pgnum.attrib.get(f"{{{W_NS}}}start")
                if fmt == "lowerRoman" and st == "1":
                    roman_starts += 1
                if fmt == "decimal" and st == "1":
                    arabic_starts += 1

        assert len(landscape_sects) == 3, f"Expected 3 Landscape sections, found {len(landscape_sects)}"
        assert pg_borders_count == 2, f"Expected 2 pgBorders (Cover + Subcover), found {pg_borders_count}"
        assert roman_starts == 1, f"Expected 1 lowerRoman start='1', found {roman_starts}"
        assert arabic_starts == 1, f"Expected 1 decimal start='1', found {arabic_starts}"

        # 8. Extract paragraph texts (excluding TOC/LOT/LOF cached entries by checking paragraphs)
        body = doc_root.find(f"{{{W_NS}}}body")
        assert body is not None

        # Collect full visible text and paragraph strings
        para_texts: list[str] = []
        for p in doc_root.findall(f".//{{{W_NS}}}p"):
            chunks = [t.text for t in p.findall(f".//{{{W_NS}}}t") if t.text]
            if chunks:
                para_texts.append("".join(chunks))

        full_text = "\n".join(para_texts)

        # Verify no raw markdown / HTML / internal tag leakage
        for leak in ["**", "![", "<!--", "-->", "<br", "&nbsp;", "$", "`", "---"]:
            assert leak not in full_text, f"Raw markup leakage detected: {leak!r}"
        for pat in [r"\bv11\.\d+\b", r"\bv6_1\b", r"\bv6\.1\.0\b", r"\bD-\d{2}\b", r"\bAC-V\d+", r"\bINV-[A-Z]+"]:
            m = re.search(pat, full_text)
            assert not m, f"Internal tag detected in compiled DOCX: {m.group(0)}"

        # Count distinct numbered Bảng captions, Hình captions (each appears 2x: once in LOT/LOF + once in body)
        table_caps = set(re.findall(r"Bảng\s+\d+\.\d+:", full_text))
        fig_caps = set(re.findall(r"Hình\s+\d+\.\d+[a-z]?:", full_text))
        bib_entries = [ln for ln in para_texts if re.match(r"^\[\d+\]\s+", ln)]
        assert len(table_caps) == 50, f"Expected 50 unique table captions, found {len(table_caps)}"
        assert len(fig_caps) == 53, f"Expected 53 unique figure captions, found {len(fig_caps)}"
        assert len(bib_entries) == 21, f"Expected 21 IEEE bibliography paragraphs, found {len(bib_entries)}"

        # Verify physical <w:tbl> count = 2 (cover+subcover info) + 2 (GVHD+GVPB) + 50 (numbered tables) = 54
        w_tables = doc_root.findall(f".//{{{W_NS}}}tbl")
        assert len(w_tables) == 54, f"Expected 54 OOXML tables, got {len(w_tables)}"

        # Verify core thesis facts preserved verbatim
        for must_have in [
            "HỆ THỐNG QUẢN LÝ VÀ KHUYẾN NGHỊ LỘ TRÌNH CÁ NHÂN HÓA (ADAPTIVE LEARNING) ỨNG DỤNG MÔ HÌNH HỌC TĂNG CƯỜNG (REINFORCEMENT LEARNING)",
            "Diệp Văn Hiếu",
            "22115053122316",
            "22T3",
            "258 / 258",
            "28 / 28",
            "221 / 221",
            "97,0%",
            "99,6%",
            "10.1038/nature14236",
            "978-0262039246",
        ]:
            assert must_have in full_text, f"Missing core thesis content in DOCX: {must_have!r}"

    print(
        f"DOCX_VERIFIED_OK | file={DOCX_PATH.name} | size={size_bytes / (1024 * 1024):.2f}MB | "
        f"xml_parts={len(parsed_xml)} | media=53 | tables=54 (50 numbered) | figs=53 | "
        f"landscape_sects=3 | bib=21"
    )


if __name__ == "__main__":
    main()
