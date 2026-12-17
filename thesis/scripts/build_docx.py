#!/usr/bin/env python3
"""Compile Plumora graduation thesis markdown chapters into a print-ready .docx using Python stdlib OOXML."""

from __future__ import annotations

import pathlib
import re
import struct
import zipfile
from dataclasses import dataclass
from xml.sax.saxutils import escape

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent
CHAPTERS_DIR = ROOT_DIR / "chapters"
OUTPUT_DOCX = ROOT_DIR / "Bao_cao_Do_an_Tot_nghiep_Plumora.docx"

CHAPTER_FILES = [
    "00_thu_tuc_dau_bao_cao.md",
    "01_mo_dau.md",
    "02_chuong_1_co_so_ly_thuyet.md",
    "03_chuong_2_phan_tich_thiet_ke.md",
    "04_chuong_3_xay_dung_chuong_trinh.md",
    "05_ket_luan_va_tai_lieu_tham_khao.md",
]

LANDSCAPE_FIGURES = {
    "fig_2_28a_erd_vi.png",
    "fig_2_28b_erd_en.png",
    "fig_3_01_pg16_implementation.png",
}

EMU_PER_CM = 360000
EMU_PER_PX = 9525

PORTRAIT_W_TWIPS = 11906
PORTRAIT_H_TWIPS = 16838
PORTRAIT_MARGINS = (1417, 1134, 1417, 1984)  # top, right, bottom, left (2.5, 2.0, 2.5, 3.5 cm)
PORTRAIT_TEXT_W_TWIPS = PORTRAIT_W_TWIPS - PORTRAIT_MARGINS[1] - PORTRAIT_MARGINS[3]  # 8788

LANDSCAPE_W_TWIPS = 16838
LANDSCAPE_H_TWIPS = 11906
LANDSCAPE_MARGINS = (1134, 1134, 1134, 1417)  # top, right, bottom, left (2.0, 2.0, 2.0, 2.5 cm)

MAX_PORTRAIT_IMG_W_EMU = int(15.5 * EMU_PER_CM)   # 5,580,000
MAX_PORTRAIT_IMG_H_EMU = int(18.5 * EMU_PER_CM)   # 6,660,000
MAX_LANDSCAPE_IMG_W_EMU = int(24.5 * EMU_PER_CM)  # 8,820,000
MAX_LANDSCAPE_IMG_H_EMU = int(14.0 * EMU_PER_CM)  # 5,040,000

NAVY_HEX = "1E3A5F"
DARK_HEX = "0F172A"
SUBTLE_HEX = "1E293B"
MUTED_HEX = "64748B"
BORDER_HEX = "CBD5E1"
ZEBRA_HEX = "F8FAFC"
SOFT_BG_HEX = "F1F5F9"

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main"
PIC_NS = "http://schemas.openxmlformats.org/drawingml/2006/picture"


@dataclass
class DocState:
    """Tracks image relationships and unique DrawingML IDs across document build."""

    media_files: list[tuple[str, bytes]]
    doc_pr_id: int = 0
    front_toc_items: list[tuple[int, str]] = None  # type: ignore[assignment]
    main_toc_items: list[tuple[int, str]] = None  # type: ignore[assignment]
    lot_items: list[str] = None  # type: ignore[assignment]
    lof_items: list[str] = None  # type: ignore[assignment]
    main_arabic_started: bool = False

    def __post_init__(self) -> None:
        self.front_toc_items = []
        self.main_toc_items = []
        self.lot_items = []
        self.lof_items = []

    def next_doc_pr_id(self) -> int:
        self.doc_pr_id += 1
        return self.doc_pr_id

    def add_image(self, png_path: pathlib.Path) -> tuple[str, int, int]:
        """Register PNG bytes into word/media and return (rId, px_w, px_h)."""
        raw = png_path.read_bytes()
        if raw[:8] != b"\x89PNG\r\n\x1a\n":
            raise ValueError(f"Invalid PNG signature: {png_path}")
        px_w, px_h = struct.unpack(">II", raw[16:24])
        idx = len(self.media_files) + 1
        filename = f"image{idx}.png"
        self.media_files.append((filename, raw))
        rid = f"rIdImg{idx}"
        return rid, px_w, px_h


def x(text: str) -> str:
    """XML-escape text preserving spaces."""
    return escape(text, {"'": "&apos;", '"': "&quot;"})


def make_run(
    text: str,
    *,
    bold: bool = False,
    italic: bool = False,
    size_half_pt: int | None = None,
    color: str | None = None,
    font: str = "Times New Roman",
) -> str:
    """Build a <w:r> XML element."""
    rpr_parts = [f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/>']
    if bold:
        rpr_parts.append("<w:b/>")
    if italic:
        rpr_parts.append("<w:i/>")
    if size_half_pt is not None:
        rpr_parts.append(f'<w:sz w:val="{size_half_pt}"/><w:szCs w:val="{size_half_pt}"/>')
    if color is not None:
        rpr_parts.append(f'<w:color w:val="{color}"/>')
    rpr = f"<w:rPr>{''.join(rpr_parts)}</w:rPr>"
    clean = text.replace("&nbsp;", "\u00A0")
    return f'<w:r>{rpr}<w:t xml:space="preserve">{x(clean)}</w:t></w:r>'


def parse_inline_runs(
    text: str,
    *,
    base_bold: bool = False,
    base_italic: bool = False,
    size_half_pt: int | None = None,
    color: str | None = None,
) -> str:
    """Convert inline **bold** segments and checkbox tokens into <w:r> XML."""
    clean = text.replace("&nbsp;", "\u00A0")
    clean = re.sub(r"^\s*-\s*\[\s\]\s*", "☐ ", clean)
    clean = clean.replace("[ ]", "☐")
    tokens = re.split(r"(\*\*[^*]+\*\*)", clean)
    runs: list[str] = []
    for tok in tokens:
        if not tok:
            continue
        if tok.startswith("**") and tok.endswith("**") and len(tok) > 4:
            runs.append(
                make_run(
                    tok[2:-2],
                    bold=True,
                    italic=base_italic,
                    size_half_pt=size_half_pt,
                    color=color,
                )
            )
        else:
            runs.append(
                make_run(
                    tok,
                    bold=base_bold,
                    italic=base_italic,
                    size_half_pt=size_half_pt,
                    color=color,
                )
            )
    return "".join(runs)


def make_paragraph(
    inner_xml: str,
    *,
    style: str = "Normal",
    jc: str | None = None,
    keep_next: bool = False,
    page_break_before: bool = False,
    spacing_before: int | None = None,
    spacing_after: int | None = None,
    line: int | None = None,
    indent_left: int | None = None,
    indent_hanging: int | None = None,
    shading_fill: str | None = None,
    border_left_color: str | None = None,
    border_bottom_color: str | None = None,
    tabs_xml: str = "",
) -> str:
    """Build a <w:p> XML element."""
    ppr: list[str] = []
    if style:
        ppr.append(f'<w:pStyle w:val="{style}"/>')
    if keep_next:
        ppr.append("<w:keepNext/>")
    if page_break_before:
        ppr.append("<w:pageBreakBefore/>")
    if border_left_color or border_bottom_color:
        b_parts: list[str] = []
        if border_left_color:
            b_parts.append(f'<w:left w:val="single" w:sz="18" w:space="10" w:color="{border_left_color}"/>')
        if border_bottom_color:
            b_parts.append(f'<w:bottom w:val="single" w:sz="12" w:space="6" w:color="{border_bottom_color}"/>')
        ppr.append(f'<w:pBdr>{"".join(b_parts)}</w:pBdr>')
    if shading_fill:
        ppr.append(f'<w:shd w:val="clear" w:color="auto" w:fill="{shading_fill}"/>')
    if tabs_xml:
        ppr.append(f"<w:tabs>{tabs_xml}</w:tabs>")
    if any(v is not None for v in (spacing_before, spacing_after, line)):
        attrs = []
        if spacing_before is not None:
            attrs.append(f'w:before="{spacing_before}"')
        if spacing_after is not None:
            attrs.append(f'w:after="{spacing_after}"')
        if line is not None:
            attrs.append(f'w:line="{line}" w:lineRule="auto"')
        ppr.append(f'<w:spacing {" ".join(attrs)}/>')
    if indent_left is not None or indent_hanging is not None:
        i_attrs = []
        if indent_left is not None:
            i_attrs.append(f'w:left="{indent_left}"')
        if indent_hanging is not None:
            i_attrs.append(f'w:hanging="{indent_hanging}"')
        ppr.append(f'<w:ind {" ".join(i_attrs)}/>')
    if jc:
        ppr.append(f'<w:jc w:val="{jc}"/>')
    ppr_xml = f"<w:pPr>{''.join(ppr)}</w:pPr>" if ppr else ""
    return f"<w:p>{ppr_xml}{inner_xml}</w:p>"


def make_pagebreak_paragraph() -> str:
    return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'


def build_sect_pr(
    *,
    landscape: bool = False,
    pg_borders: bool = False,
    include_header: bool = False,
    footer_rid: str | None = None,
    pg_num_fmt: str | None = None,
    pg_num_start: int | None = None,
) -> str:
    """Create a <w:sectPr> XML block for Portrait/Landscape sections."""
    parts: list[str] = []
    if include_header:
        parts.append('<w:headerReference w:type="default" r:id="rIdHdr1"/>')
    if footer_rid:
        parts.append(f'<w:footerReference w:type="default" r:id="{footer_rid}"/>')

    if landscape:
        parts.append(
            f'<w:pgSz w:w="{LANDSCAPE_W_TWIPS}" w:h="{LANDSCAPE_H_TWIPS}" w:orient="landscape"/>'
        )
        t, r, b, l = LANDSCAPE_MARGINS
    else:
        parts.append(f'<w:pgSz w:w="{PORTRAIT_W_TWIPS}" w:h="{PORTRAIT_H_TWIPS}"/>')
        t, r, b, l = PORTRAIT_MARGINS

    parts.append(
        f'<w:pgMar w:top="{t}" w:right="{r}" w:bottom="{b}" w:left="{l}" '
        f'w:header="720" w:footer="720" w:gutter="0"/>'
    )

    if pg_borders:
        parts.append(
            '<w:pgBorders w:offsetFrom="page">'
            f'<w:top w:val="double" w:sz="12" w:space="24" w:color="{NAVY_HEX}"/>'
            f'<w:left w:val="double" w:sz="12" w:space="24" w:color="{NAVY_HEX}"/>'
            f'<w:bottom w:val="double" w:sz="12" w:space="24" w:color="{NAVY_HEX}"/>'
            f'<w:right w:val="double" w:sz="12" w:space="24" w:color="{NAVY_HEX}"/>'
            '</w:pgBorders>'
        )

    if pg_num_fmt is not None or pg_num_start is not None:
        attrs = []
        if pg_num_fmt is not None:
            attrs.append(f'w:fmt="{pg_num_fmt}"')
        if pg_num_start is not None:
            attrs.append(f'w:start="{pg_num_start}"')
        parts.append(f'<w:pgNumType {" ".join(attrs)}/>')

    return f'<w:sectPr>{"".join(parts)}</w:sectPr>'


def make_section_break_paragraph(sect_pr_xml: str) -> str:
    return f"<w:p><w:pPr>{sect_pr_xml}</w:pPr></w:p>"


def make_image_paragraph(
    state: DocState,
    png_path: pathlib.Path,
    alt_text: str,
    *,
    landscape: bool,
) -> str:
    """Embed PNG scaled cleanly to page bounds inside a centered <w:p> glued to its caption."""
    rid, px_w, px_h = state.add_image(png_path)
    max_w = MAX_LANDSCAPE_IMG_W_EMU if landscape else MAX_PORTRAIT_IMG_W_EMU
    max_h = MAX_LANDSCAPE_IMG_H_EMU if landscape else MAX_PORTRAIT_IMG_H_EMU

    nat_w = px_w * EMU_PER_PX
    nat_h = px_h * EMU_PER_PX
    scale = min(max_w / nat_w, max_h / nat_h)
    # Never upscale blurry thumbnails above 1.15x native size
    scale = min(scale, 1.15)
    cx = max(1, int(round(nat_w * scale)))
    cy = max(1, int(round(nat_h * scale)))

    doc_id = state.next_doc_pr_id()
    pic_id = state.next_doc_pr_id()
    safe_alt = x(alt_text[:180])
    img_name = x(png_path.name)

    drawing = (
        "<w:drawing>"
        '<wp:inline distT="0" distB="0" distL="0" distR="0">'
        f'<wp:extent cx="{cx}" cy="{cy}"/>'
        '<wp:effectExtent l="0" t="0" r="0" b="0"/>'
        f'<wp:docPr id="{doc_id}" name="{img_name}" descr="{safe_alt}"/>'
        "<wp:cNvGraphicFramePr>"
        '<a:graphicFrameLocks noChangeAspect="1"/>'
        "</wp:cNvGraphicFramePr>"
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        "<pic:pic>"
        "<pic:nvPicPr>"
        f'<pic:cNvPr id="{pic_id}" name="{img_name}"/>'
        "<pic:cNvPicPr/>"
        "</pic:nvPicPr>"
        "<pic:blipFill>"
        f'<a:blip r:embed="{rid}"/>'
        "<a:stretch><a:fillRect/></a:stretch>"
        "</pic:blipFill>"
        "<pic:spPr>"
        f'<a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
        "</pic:spPr>"
        "</pic:pic>"
        "</a:graphicData></a:graphic>"
        "</wp:inline>"
        "</w:drawing>"
    )
    return make_paragraph(
        f"<w:r>{drawing}</w:r>",
        style="Normal",
        jc="center",
        keep_next=True,
        spacing_before=120,
        spacing_after=80,
        line=240,
    )


def parse_md_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [c.strip() for c in stripped.split("|")]


def parse_alignments(sep_line: str, ncols: int) -> list[str]:
    cells = parse_md_row(sep_line)
    aligns: list[str] = []
    for c in cells[:ncols]:
        s = c.strip()
        if s.startswith(":") and s.endswith(":"):
            aligns.append("center")
        elif s.endswith(":"):
            aligns.append("right")
        else:
            aligns.append("left")
    while len(aligns) < ncols:
        aligns.append("left")
    return aligns


def infer_col_widths(rows: list[list[str]], ncols: int, total_twips: int) -> list[int]:
    """Compute balanced column widths proportional to observed content lengths."""
    if ncols <= 1:
        return [total_twips]
    max_lens = [4] * ncols
    for r in rows[:40]:
        for i in range(min(ncols, len(r))):
            plain = re.sub(r"<br\s*/?>", " ", r[i]).replace("**", "")
            max_lens[i] = max(max_lens[i], min(55, len(plain)))
    # Slight square-root damping prevents one huge description column from starving numeric columns
    weights = [max(3.5, ln ** 0.72) for ln in max_lens]
    wsum = sum(weights)
    widths = [max(680, int(round(total_twips * w / wsum))) for w in weights]
    diff = total_twips - sum(widths)
    idx_max = widths.index(max(widths))
    widths[idx_max] += diff
    return widths


def build_table_xml(
    rows: list[list[str]],
    aligns: list[str],
    *,
    cover_style: bool = False,
) -> str:
    """Build a styled OOXML <w:tbl> element."""
    ncols = len(rows[0])
    total_w = PORTRAIT_TEXT_W_TWIPS
    col_widths = infer_col_widths(rows, ncols, total_w)

    if cover_style and ncols == 2:
        col_widths = [int(total_w * 0.38), total_w - int(total_w * 0.38)]

    font_sz = 25 if cover_style else (20 if ncols >= 7 else 22)
    tbl_borders = (
        "<w:tblBorders>"
        f'<w:top w:val="single" w:sz="6" w:space="0" w:color="{BORDER_HEX}"/>'
        f'<w:left w:val="single" w:sz="6" w:space="0" w:color="{BORDER_HEX}"/>'
        f'<w:bottom w:val="single" w:sz="6" w:space="0" w:color="{BORDER_HEX}"/>'
        f'<w:right w:val="single" w:sz="6" w:space="0" w:color="{BORDER_HEX}"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{BORDER_HEX}"/>'
        f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="{BORDER_HEX}"/>'
        "</w:tblBorders>"
    )
    tbl_pr = (
        "<w:tblPr>"
        f'<w:tblW w:w="{total_w}" w:type="dxa"/>'
        '<w:jc w:val="center"/>'
        '<w:tblLayout w:type="fixed"/>'
        f"{tbl_borders}"
        '<w:tblCellMar>'
        '<w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/>'
        '<w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/>'
        "</w:tblCellMar>"
        "</w:tblPr>"
    )
    grid = f"<w:tblGrid>{''.join(f'<w:gridCol w:w=\"{w}\"/>' for w in col_widths)}</w:tblGrid>"

    tr_xml_list: list[str] = []
    for r_idx, row in enumerate(rows):
        is_header = (r_idx == 0) and not cover_style
        tr_pr_parts = ["<w:cantSplit/>"]
        if is_header:
            tr_pr_parts.append("<w:tblHeader/>")
        tr_pr = f"<w:trPr>{''.join(tr_pr_parts)}</w:trPr>"

        tc_xml_list: list[str] = []
        for c_idx in range(ncols):
            cell_raw = row[c_idx] if c_idx < len(row) else ""
            w_val = col_widths[c_idx]
            al = aligns[c_idx] if c_idx < len(aligns) else "left"

            fill = None
            text_color = DARK_HEX
            cell_bold = False
            if is_header:
                fill = NAVY_HEX
                text_color = "FFFFFF"
                cell_bold = True
            elif cover_style and r_idx == 0:
                fill = SOFT_BG_HEX
                cell_bold = True
                text_color = NAVY_HEX
            elif cover_style and c_idx == 0:
                fill = ZEBRA_HEX
                cell_bold = True
            elif not cover_style and r_idx % 2 == 0:
                fill = ZEBRA_HEX

            shd_xml = f'<w:shd w:val="clear" w:color="auto" w:fill="{fill}"/>' if fill else ""
            tc_pr = (
                f'<w:tcPr><w:tcW w:w="{w_val}" w:type="dxa"/>'
                f'<w:vAlign w:val="center"/>{shd_xml}</w:tcPr>'
            )

            sub_lines = re.split(r"<br\s*/?>", cell_raw)
            p_list = [
                make_paragraph(
                    parse_inline_runs(
                        sl.strip(),
                        base_bold=cell_bold,
                        size_half_pt=font_sz,
                        color=text_color,
                    ),
                    style="TableText",
                    jc="center" if is_header else al,
                    spacing_before=20,
                    spacing_after=20,
                    line=264,
                )
                for sl in sub_lines
            ]
            tc_xml_list.append(f"<w:tc>{tc_pr}{''.join(p_list)}</w:tc>")

        tr_xml_list.append(f"<w:tr>{tr_pr}{''.join(tc_xml_list)}</w:tr>")

    return f"<w:tbl>{tbl_pr}{grid}{''.join(tr_xml_list)}</w:tbl>"


def build_toc_block(instr: str, items: list[tuple[int, str]] | list[str], *, empty_hint: str) -> str:
    """Build a genuine Word complex TOC/LOT/LOF field pre-populated with clean entries."""
    out: list[str] = []
    out.append(
        "<w:p><w:pPr><w:spacing w:before=\"0\" w:after=\"60\"/></w:pPr>"
        '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
        f'<w:r><w:instrText xml:space="preserve"> {x(instr)} </w:instrText></w:r>'
        '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
        "</w:p>"
    )
    tab_def = f'<w:tab w:val="right" w:leader="dot" w:pos="{PORTRAIT_TEXT_W_TWIPS}"/>'
    if items:
        for item in items:
            if isinstance(item, tuple):
                lvl, title = item
                indent = max(0, (lvl - 1) * 320)
                bold = lvl == 1
                sz = 26 if lvl == 1 else (24 if lvl == 2 else 23)
            else:
                indent = 0
                title = item
                bold = False
                sz = 24
            runs = (
                make_run(title, bold=bold, size_half_pt=sz, color=DARK_HEX)
                + '<w:r><w:tab/></w:r>'
                + make_run("—", size_half_pt=sz, color=MUTED_HEX)
            )
            out.append(
                make_paragraph(
                    runs,
                    style="Normal",
                    jc="left",
                    indent_left=indent if indent else None,
                    spacing_before=20,
                    spacing_after=40,
                    line=280,
                    tabs_xml=tab_def,
                )
            )
    else:
        out.append(make_paragraph(make_run(empty_hint, italic=True, color=MUTED_HEX)))

    out.append(
        "<w:p><w:pPr><w:spacing w:before=\"60\" w:after=\"120\"/></w:pPr>"
        '<w:r><w:fldChar w:fldCharType="end"/></w:r>'
        + make_run(
            "Ghi chú: Nhấn Ctrl+A rồi F9 trong Microsoft Word (hoặc Cập nhật mục lục trong Google Docs) để điền số trang chính xác.",
            italic=True,
            size_half_pt=21,
            color=MUTED_HEX,
        )
        + "</w:p>"
    )
    return "".join(out)


def collect_document_metadata(state: DocState) -> None:
    """First pass over all chapters to collect TOC headings, 50 tables, and 52 figures."""
    in_front = False
    in_main = False
    for fname in CHAPTER_FILES:
        txt = (CHAPTERS_DIR / fname).read_text(encoding="utf-8")
        for raw in txt.splitlines():
            line = raw.strip()
            if line == "<!-- FRONT_MATTER_START -->":
                in_front = True
                continue
            if line == "<!-- MAIN_SECTION_START -->":
                in_front = False
                in_main = True
                continue
            if line.startswith("# "):
                title = line[2:].strip()
                if in_front and title not in {"MỤC LỤC", "DANH MỤC BẢNG BIỂU", "DANH MỤC HÌNH VẼ"}:
                    state.front_toc_items.append((1, title))
                elif in_main:
                    state.main_toc_items.append((1, title))
            elif line.startswith("## ") and in_main:
                state.main_toc_items.append((2, line[3:].strip()))
            elif line.startswith("### ") and in_main:
                state.main_toc_items.append((3, line[4:].strip()))

            if re.match(r"^Bảng\s+\d+\.\d+[a-z]?:", line):
                state.lot_items.append(line)
            if re.match(r"^Hình\s+\d+\.\d+[a-z]?:", line):
                state.lof_items.append(line)


def is_landscape_image_line(line: str) -> bool:
    m = re.match(r"^!\[[^\]]*\]\(([^)]+)\)$", line.strip())
    if not m:
        return False
    return pathlib.Path(m.group(1)).name in LANDSCAPE_FIGURES


def render_cover_paragraph(line: str, region: str) -> str | None:
    """Render Cover and Sub-cover non-table lines with formal typography."""
    s = line.strip()
    if not s:
        return None
    if s == "---":
        return make_paragraph(
            "",
            style="Normal",
            jc="center",
            border_bottom_color=NAVY_HEX,
            spacing_before=80,
            spacing_after=140,
            line=240,
        )
    if s == "[ĐIỀN TÊN TRƯỜNG]":
        return make_paragraph(
            make_run(s, bold=True, size_half_pt=28, color=NAVY_HEX),
            jc="center",
            spacing_before=80,
            spacing_after=40,
            line=280,
        )
    if s == "**[ĐIỀN TÊN KHOA]**":
        return make_paragraph(
            make_run("[ĐIỀN TÊN KHOA]", bold=True, size_half_pt=28, color=NAVY_HEX),
            jc="center",
            spacing_before=20,
            spacing_after=120,
            line=280,
        )
    if s.startswith("# "):
        return make_paragraph(
            make_run(s[2:].strip(), bold=True, size_half_pt=40, color=NAVY_HEX),
            jc="center",
            spacing_before=420 if region == "cover" else 280,
            spacing_after=140,
            line=300,
        )
    if s.startswith("## "):
        return make_paragraph(
            make_run(s[3:].strip(), bold=True, size_half_pt=30, color=DARK_HEX),
            jc="center",
            spacing_before=120,
            spacing_after=360 if region == "cover" else 180,
            line=360,
        )
    if s == "[ĐIỀN THÁNG/NĂM BẢO VỆ]":
        return make_paragraph(
            make_run(s, bold=True, size_half_pt=26, color=NAVY_HEX),
            jc="center",
            spacing_before=600 if region == "cover" else 400,
            spacing_after=40,
            line=280,
        )
    if s.startswith("**Ngành:**") or s.startswith("**Đề tài:**") or s.startswith("**Tên đề tài"):
        return make_paragraph(
            parse_inline_runs(s, size_half_pt=26, color=DARK_HEX),
            jc="center",
            spacing_before=60,
            spacing_after=80,
            line=300,
        )
    # English subtitle on Subcover
    return make_paragraph(
        parse_inline_runs(s, base_italic=True, size_half_pt=25, color=SUBTLE_HEX),
        jc="center",
        spacing_before=40,
        spacing_after=220,
        line=320,
    )


def render_all_chapters(state: DocState) -> list[str]:
    """Second pass: parse all 6 chapters into sequential WordprocessingML body elements."""
    elements: list[str] = []
    region = "cover"
    just_broke_page = True
    just_closed_landscape = False
    main_started = False

    def close_portrait_for_main_start() -> None:
        nonlocal just_broke_page, main_started
        elements.append(
            make_section_break_paragraph(
                build_sect_pr(
                    landscape=False,
                    pg_borders=False,
                    include_header=False,
                    footer_rid="rIdFtr1",
                    pg_num_fmt="lowerRoman",
                    pg_num_start=1,
                )
            )
        )
        main_started = True
        just_broke_page = True

    def emit_portrait_section_break() -> None:
        nonlocal just_broke_page, just_closed_landscape
        start_num = 1 if not state.main_arabic_started else None
        state.main_arabic_started = True
        elements.append(
            make_section_break_paragraph(
                build_sect_pr(
                    landscape=False,
                    pg_borders=False,
                    include_header=True,
                    footer_rid="rIdFtr2",
                    pg_num_fmt="decimal",
                    pg_num_start=start_num,
                )
            )
        )
        just_broke_page = True
        just_closed_landscape = False

    def emit_landscape_section_break() -> None:
        nonlocal just_broke_page, just_closed_landscape
        elements.append(
            make_section_break_paragraph(
                build_sect_pr(
                    landscape=True,
                    pg_borders=False,
                    include_header=True,
                    footer_rid="rIdFtr2",
                    pg_num_fmt="decimal",
                    pg_num_start=None,
                )
            )
        )
        just_broke_page = True
        just_closed_landscape = True

    for fname in CHAPTER_FILES:
        chapter_path = CHAPTERS_DIR / fname
        lines = chapter_path.read_text(encoding="utf-8").splitlines()
        i = 0
        while i < len(lines):
            raw = lines[i]
            s = raw.strip()

            # Region markers
            if s == "<!-- COVER_START -->":
                region = "cover"
                i += 1
                continue
            if s == "<!-- COVER_END -->":
                elements.append(
                    make_section_break_paragraph(
                        build_sect_pr(landscape=False, pg_borders=True, include_header=False, footer_rid=None)
                    )
                )
                just_broke_page = True
                i += 1
                continue
            if s == "<!-- SUBCOVER_START -->":
                region = "subcover"
                i += 1
                continue
            if s == "<!-- SUBCOVER_END -->":
                elements.append(
                    make_section_break_paragraph(
                        build_sect_pr(landscape=False, pg_borders=True, include_header=False, footer_rid=None)
                    )
                )
                just_broke_page = True
                i += 1
                continue
            if s == "<!-- FRONT_MATTER_START -->":
                region = "front"
                i += 1
                continue
            if s == "<!-- MAIN_SECTION_START -->":
                region = "main"
                if not main_started:
                    close_portrait_for_main_start()
                i += 1
                continue

            if s == "<!-- PAGEBREAK -->":
                if not just_broke_page:
                    elements.append(make_pagebreak_paragraph())
                    just_broke_page = True
                i += 1
                continue

            if s == "<!-- TOC -->":
                all_toc = state.front_toc_items + state.main_toc_items
                elements.append(build_toc_block('TOC \\o "1-3" \\h \\z \\u', all_toc, empty_hint="(Trống)"))
                just_broke_page = False
                i += 1
                continue
            if s == "<!-- LOT -->":
                elements.append(build_toc_block('TOC \\h \\z \\c "Bảng"', state.lot_items, empty_hint="(Trống)"))
                just_broke_page = False
                i += 1
                continue
            if s == "<!-- LOF -->":
                elements.append(build_toc_block('TOC \\h \\z \\c "Hình"', state.lof_items, empty_hint="(Trống)"))
                just_broke_page = False
                i += 1
                continue

            if not s:
                i += 1
                continue

            # Markdown Table block
            if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:\-\|]+\|$", lines[i + 1].strip()):
                header_cells = parse_md_row(s)
                aligns = parse_alignments(lines[i + 1].strip(), len(header_cells))
                table_rows = [header_cells]
                i += 2
                while i < len(lines) and lines[i].strip().startswith("|"):
                    table_rows.append(parse_md_row(lines[i]))
                    i += 1
                elements.append(build_table_xml(table_rows, aligns, cover_style=(region in {"cover", "subcover"})))
                elements.append(make_paragraph("", spacing_before=0, spacing_after=80, line=240))
                just_broke_page = False
                continue

            # Cover & Sub-cover custom layout
            if region in {"cover", "subcover"}:
                p_xml = render_cover_paragraph(raw, region)
                if p_xml:
                    elements.append(p_xml)
                    just_broke_page = False
                i += 1
                continue

            # Landscape Figure + its immediately following Caption
            if is_landscape_image_line(s):
                img_match = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", s)
                assert img_match is not None
                alt_text, rel_path = img_match.groups()
                png_path = (chapter_path.parent / rel_path).resolve()

                if not just_closed_landscape:
                    emit_portrait_section_break()
                elements.append(make_image_paragraph(state, png_path, alt_text, landscape=True))
                i += 1
                while i < len(lines) and not lines[i].strip():
                    i += 1
                if i < len(lines) and re.match(r"^Hình\s+\d+\.\d+[a-z]?:", lines[i].strip()):
                    cap = lines[i].strip()
                    elements.append(make_paragraph(parse_inline_runs(cap, base_bold=True, base_italic=True, size_half_pt=24, color=SUBTLE_HEX), style="Caption", jc="center"))
                    i += 1
                emit_landscape_section_break()
                continue

            just_closed_landscape = False

            # Regular Portrait Image
            img_match = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", s)
            if img_match:
                alt_text, rel_path = img_match.groups()
                png_path = (chapter_path.parent / rel_path).resolve()
                elements.append(make_image_paragraph(state, png_path, alt_text, landscape=False))
                just_broke_page = False
                i += 1
                continue

            # Horizontal rule inside chapters: subtle spacing rather than literal "---"
            if s == "---":
                i += 1
                continue

            # Headings
            if s.startswith("# "):
                need_pb = (region == "main") and (not just_broke_page)
                elements.append(
                    make_paragraph(
                        make_run(s[2:].strip(), bold=True, size_half_pt=30, color=NAVY_HEX),
                        style="Heading1",
                        jc="center",
                        keep_next=True,
                        page_break_before=need_pb,
                    )
                )
                just_broke_page = False
                i += 1
                continue
            if s.startswith("## "):
                elements.append(
                    make_paragraph(
                        make_run(s[3:].strip(), bold=True, size_half_pt=28, color=NAVY_HEX),
                        style="Heading2",
                        jc="left",
                        keep_next=True,
                    )
                )
                just_broke_page = False
                i += 1
                continue
            if s.startswith("### "):
                elements.append(
                    make_paragraph(
                        make_run(s[4:].strip(), bold=True, size_half_pt=26, color=DARK_HEX),
                        style="Heading3",
                        jc="left",
                        keep_next=True,
                    )
                )
                just_broke_page = False
                i += 1
                continue
            if s.startswith("#### "):
                elements.append(
                    make_paragraph(
                        make_run(s[5:].strip(), bold=True, italic=True, size_half_pt=26, color=SUBTLE_HEX),
                        style="Heading4",
                        jc="left",
                        keep_next=True,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Captions
            if re.match(r"^Bảng\s+\d+\.\d+[a-z]?:", s):
                elements.append(
                    make_paragraph(
                        make_run(s, bold=True, italic=True, size_half_pt=24, color=SUBTLE_HEX),
                        style="Caption",
                        jc="left",
                        keep_next=True,
                        spacing_before=140,
                        spacing_after=60,
                    )
                )
                just_broke_page = False
                i += 1
                continue
            if re.match(r"^Hình\s+\d+\.\d+[a-z]?:", s):
                elements.append(
                    make_paragraph(
                        make_run(s, bold=True, italic=True, size_half_pt=24, color=SUBTLE_HEX),
                        style="Caption",
                        jc="center",
                        spacing_before=40,
                        spacing_after=160,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Display Equation lines (2-space indented non-list lines in Ch2)
            if re.match(r"^  [^\s\-]", raw):
                elements.append(
                    make_paragraph(
                        make_run(s, bold=False, size_half_pt=24, color=DARK_HEX),
                        style="Equation",
                        jc="center",
                        shading_fill=ZEBRA_HEX,
                        border_left_color=NAVY_HEX,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Sub-bullets (2 or 3 leading spaces + "- ")
            if re.match(r"^  +\-\s+", raw):
                content = re.sub(r"^  +\-\s+", "", raw)
                elements.append(
                    make_paragraph(
                        make_run("– ", bold=True, size_half_pt=26, color=DARK_HEX)
                        + parse_inline_runs(content, size_half_pt=26, color=DARK_HEX),
                        style="Normal",
                        jc="both",
                        indent_left=960,
                        indent_hanging=240,
                        spacing_before=20,
                        spacing_after=60,
                        line=340,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Top-level bullets ("- ")
            if raw.startswith("- "):
                content = raw[2:].strip()
                if content.startswith("[ ] "):
                    runs = parse_inline_runs(raw, size_half_pt=26, color=DARK_HEX)
                    elements.append(make_paragraph(runs, style="Normal", jc="left", indent_left=360, spacing_after=80))
                else:
                    elements.append(
                        make_paragraph(
                            make_run("• ", bold=True, size_half_pt=26, color=NAVY_HEX)
                            + parse_inline_runs(content, size_half_pt=26, color=DARK_HEX),
                            style="Normal",
                            jc="both",
                            indent_left=567,
                            indent_hanging=283,
                            spacing_before=20,
                            spacing_after=80,
                            line=360,
                        )
                    )
                just_broke_page = False
                i += 1
                continue

            # Numbered items ("1. ", "2. ", ...)
            num_m = re.match(r"^(\d+\.)\s+(.*)$", s)
            if num_m:
                num_lbl, rest = num_m.groups()
                elements.append(
                    make_paragraph(
                        make_run(f"{num_lbl} ", bold=True, size_half_pt=26, color=NAVY_HEX)
                        + parse_inline_runs(rest, size_half_pt=26, color=DARK_HEX),
                        style="Normal",
                        jc="both",
                        indent_left=567,
                        indent_hanging=340,
                        spacing_before=30,
                        spacing_after=80,
                        line=360,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # IEEE Reference lines ("[1] ...")
            ref_m = re.match(r"^(\[\d+\])\s+(.*)$", s)
            if ref_m:
                ref_id, ref_body = ref_m.groups()
                elements.append(
                    make_paragraph(
                        make_run(f"{ref_id} ", bold=True, size_half_pt=25, color=NAVY_HEX)
                        + parse_inline_runs(ref_body, size_half_pt=25, color=DARK_HEX),
                        style="Normal",
                        jc="both",
                        indent_left=640,
                        indent_hanging=640,
                        spacing_before=30,
                        spacing_after=90,
                        line=312,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Front-matter right-aligned signature lines
            if region == "front" and (
                s.startswith("[ĐIỀN ĐỊA ĐIỂM]")
                or s in {
                    "**Giảng viên hướng dẫn**",
                    "**Giảng viên phản biện**",
                    "(Ký và ghi rõ họ tên)",
                    "**Sinh viên thực hiện**",
                    "**Diệp Văn Hiếu**",
                }
            ):
                sp_after = 620 if s == "(Ký và ghi rõ họ tên)" else (520 if s == "**Sinh viên thực hiện**" else 60)
                elements.append(
                    make_paragraph(
                        parse_inline_runs(s, size_half_pt=26, color=DARK_HEX),
                        style="Normal",
                        jc="right",
                        spacing_before=40,
                        spacing_after=sp_after,
                        line=280,
                    )
                )
                just_broke_page = False
                i += 1
                continue

            # Standard body paragraph
            elements.append(
                make_paragraph(
                    parse_inline_runs(s, size_half_pt=26, color=DARK_HEX),
                    style="Normal",
                    jc="both",
                )
            )
            just_broke_page = False
            i += 1

    # Final trailing section properties (Portrait, Arabic continuous page numbering)
    start_num = 1 if not state.main_arabic_started else None
    elements.append(
        build_sect_pr(
            landscape=False,
            pg_borders=False,
            include_header=True,
            footer_rid="rIdFtr2",
            pg_num_fmt="decimal",
            pg_num_start=start_num,
        )
    )
    return elements


def build_styles_xml() -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{W_NS}">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="26"/><w:szCs w:val="26"/>
        <w:lang w:val="vi-VN"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="120" w:line="360" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>

  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:before="0" w:after="120" w:line="360" w:lineRule="auto"/>
      <w:jc w:val="both"/>
    </w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:sz w:val="26"/><w:szCs w:val="26"/>
      <w:color w:val="{DARK_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="200" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="center"/>
      <w:outlineLvl w:val="0"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="30"/><w:szCs w:val="30"/>
      <w:color w:val="{NAVY_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="240" w:after="120" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="left"/>
      <w:outlineLvl w:val="1"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="28"/><w:szCs w:val="28"/>
      <w:color w:val="{NAVY_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="180" w:after="80" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="left"/>
      <w:outlineLvl w:val="2"/>
    </w:pPr>
    <w:rPr>
      <w:b/>
      <w:sz w:val="26"/><w:szCs w:val="26"/>
      <w:color w:val="{DARK_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Heading4">
    <w:name w:val="heading 4"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:keepNext/>
      <w:spacing w:before="140" w:after="60" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="left"/>
      <w:outlineLvl w:val="3"/>
    </w:pPr>
    <w:rPr>
      <w:b/><w:i/>
      <w:sz w:val="26"/><w:szCs w:val="26"/>
      <w:color w:val="{SUBTLE_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Caption">
    <w:name w:val="caption"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr>
      <w:spacing w:before="60" w:after="160" w:line="280" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:b/><w:i/>
      <w:sz w:val="24"/><w:szCs w:val="24"/>
      <w:color w:val="{SUBTLE_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="TableText">
    <w:name w:val="Table Text"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="20" w:after="40" w:line="276" w:lineRule="auto"/>
      <w:jc w:val="left"/>
    </w:pPr>
    <w:rPr>
      <w:sz w:val="22"/><w:szCs w:val="22"/>
      <w:color w:val="{DARK_HEX}"/>
    </w:rPr>
  </w:style>

  <w:style w:type="paragraph" w:styleId="Equation">
    <w:name w:val="Equation"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr>
      <w:spacing w:before="100" w:after="100" w:line="300" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:rPr>
      <w:sz w:val="24"/><w:szCs w:val="24"/>
      <w:color w:val="{DARK_HEX}"/>
    </w:rPr>
  </w:style>
</w:styles>
"""


def build_settings_xml() -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="{W_NS}">
  <w:updateFields w:val="true"/>
  <w:defaultTabStop w:val="720"/>
  <w:characterSpacingControl w:val="doNotCompress"/>
  <w:compat>
    <w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>
  </w:compat>
</w:settings>
"""


def build_header1_xml() -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="{W_NS}">
  <w:p>
    <w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="{BORDER_HEX}"/></w:pBdr>
      <w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="right"/>
    </w:pPr>
    {make_run("Đồ án Tốt nghiệp — Hệ thống Plumora", italic=True, size_half_pt=20, color=MUTED_HEX)}
  </w:p>
</w:hdr>
"""


def build_footer_xml() -> str:
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="{W_NS}">
  <w:p>
    <w:pPr>
      <w:spacing w:before="40" w:after="0" w:line="240" w:lineRule="auto"/>
      <w:jc w:val="center"/>
    </w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="{MUTED_HEX}"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="{MUTED_HEX}"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="{MUTED_HEX}"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="{MUTED_HEX}"/></w:rPr><w:t>1</w:t></w:r>
    <w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="22"/><w:color w:val="{MUTED_HEX}"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>
"""


def build_content_types_xml() -> str:
    return """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>
"""


def build_root_rels_xml() -> str:
    return """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"""


def build_doc_rels_xml(state: DocState) -> str:
    rels = [
        '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
        '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>',
        '<Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>',
        '<Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>',
        '<Relationship Id="rIdFtr2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer2.xml"/>',
    ]
    for idx, (fname, _) in enumerate(state.media_files, start=1):
        rels.append(
            f'<Relationship Id="rIdImg{idx}" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" '
            f'Target="media/{fname}"/>'
        )
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n  '
        + "\n  ".join(rels)
        + "\n</Relationships>\n"
    )


def build_document_xml(body_elements: list[str]) -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        f'<w:document xmlns:w="{W_NS}" xmlns:r="{R_NS}" xmlns:wp="{WP_NS}" '
        f'xmlns:a="{A_NS}" xmlns:pic="{PIC_NS}">\n'
        f"  <w:body>{''.join(body_elements)}</w:body>\n"
        "</w:document>\n"
    )


def main() -> None:
    state = DocState(media_files=[])
    collect_document_metadata(state)
    body_elements = render_all_chapters(state)

    with zipfile.ZipFile(OUTPUT_DOCX, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", build_content_types_xml())
        zf.writestr("_rels/.rels", build_root_rels_xml())
        zf.writestr("word/styles.xml", build_styles_xml())
        zf.writestr("word/settings.xml", build_settings_xml())
        zf.writestr("word/header1.xml", build_header1_xml())
        zf.writestr("word/footer1.xml", build_footer_xml())
        zf.writestr("word/footer2.xml", build_footer_xml())
        zf.writestr("word/_rels/document.xml.rels", build_doc_rels_xml(state))
        zf.writestr("word/document.xml", build_document_xml(body_elements))
        for fname, raw in state.media_files:
            zf.writestr(f"word/media/{fname}", raw)

    size_mb = OUTPUT_DOCX.stat().st_size / (1024 * 1024)
    print(
        f"BUILT_DOCX: {OUTPUT_DOCX} ({size_mb:.2f} MB) | "
        f"images={len(state.media_files)} | tables={len(state.lot_items)} | figs={len(state.lof_items)}"
    )


if __name__ == "__main__":
    main()
