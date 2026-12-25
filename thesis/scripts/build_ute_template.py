#!/usr/bin/env python3
"""Generate the UTE-UDN (Khoa Công nghệ Số) Graduation Thesis Word template.

Produces a clean, standards-compliant .docx template with:
  - A4 page setup (Top/Bottom 2.5 cm, Left 3.0 cm, Right 2.0 cm, Header/Footer 1.6 cm)
  - Full Times New Roman Vietnamese-safe font configuration across docDefaults/styles/runs
  - Required styles: Normal, Heading 1, Heading 2, Heading 3, AppendixText, Caption
  - 3 sections separated by Next Page section breaks:
      * Section 1: Cover, Subcover, Advisor/Reviewer sheets, Abstract, Assignment placeholder (no page numbers)
      * Section 2: Preface/Thanks, Declaration, Auto TOC, Auto LOT/LOF, Abbreviations (Roman i, ii, iii...)
      * Section 3: Main thesis skeleton with italic 10 pt header, 2-col 10 pt footer & Arabic page numbers (from 1)
  - <w:updateFields w:val="true"/> enabled in word/settings.xml
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

# ---------------------------------------------------------------------------
# Administrative metadata (pre-filled verbatim for Plumora graduation thesis)
# ---------------------------------------------------------------------------
ORG_NAME = "ĐẠI HỌC ĐÀ NẴNG"
UNIVERSITY_NAME = "TRƯỜNG ĐẠI HỌC SƯ PHẠM KỸ THUẬT"
FACULTY_NAME = "KHOA CÔNG NGHỆ SỐ"
MAJOR_NAME = "Công nghệ thông tin"
THESIS_TITLE_VI = (
    "Hệ thống Quản lý và Khuyến nghị Lộ trình Cá nhân hóa (Adaptive Learning) "
    "Ứng dụng Mô hình Học tăng cường (Reinforcement Learning)"
)
THESIS_TITLE_EN = (
    "Plumora: Adaptive Learning-Path Management and Recommendation System "
    "Using Graph Reinforcement Learning"
)
STUDENT_NAME = "Diệp Văn Hiếu"
STUDENT_ID = "22115053122316"
STUDENT_CLASS = "22T3"
ADVISOR_PLACEHOLDER = "[ĐIỀN HỌ TÊN GIẢNG VIÊN HƯỚNG DẪN]"
ADVISOR_FOOTER_PLACEHOLDER = "[ĐIỀN HỌ TÊN GVHD]"
REVIEWER_PLACEHOLDER = "[ĐIỀN HỌ TÊN GIẢNG VIÊN PHẢN BIỆN]"
LOCATION_TIME = "Đà Nẵng, tháng 12/2026"

FONT_NAME = "Times New Roman"
BLACK = RGBColor(0, 0, 0)
MUTED_HEX = "595959"
BORDER_HEX = "000000"
SOFT_BORDER_HEX = "BFBFBF"
HEADER_FILL_HEX = "E9EEF4"
PLACEHOLDER_FILL_HEX = "F7F9FC"

DEFAULT_OUTPUT = (
    Path(__file__).resolve().parent.parent
    / "225_GVHD_22115053122316_DiepVanHieu_Plumora_Template.docx"
)

# Abbreviations list aligned with Plumora thesis
ABBREVIATIONS: list[tuple[str, str, str]] = [
    ("AI", "Artificial Intelligence", "Trí tuệ nhân tạo"),
    ("API", "Application Programming Interface", "Giao diện lập trình ứng dụng"),
    ("CI/CD", "Continuous Integration / Continuous Deployment", "Tích hợp và triển khai liên tục"),
    ("CMS", "Content Management System", "Hệ thống quản trị nội dung học liệu"),
    ("CSDL", "Cơ sở dữ liệu", "Hệ thống lưu trữ dữ liệu có cấu trúc"),
    ("DAG", "Directed Acyclic Graph", "Đồ thị có hướng không chu trình"),
    ("ERD", "Entity-Relationship Diagram", "Sơ đồ thực thể liên kết"),
    ("GNN", "Graph Neural Network", "Mạng nơ-ron đồ thị"),
    ("GVHD", "Giảng viên hướng dẫn", "Cán bộ chuyên môn hướng dẫn đồ án"),
    ("GVPB", "Giảng viên phản biện", "Cán bộ chuyên môn phản biện đồ án"),
    ("JWT", "JSON Web Token", "Chuỗi mã thông báo xác thực phiên làm việc"),
    ("KG", "Knowledge Graph", "Đồ thị tri thức biểu diễn khái niệm và tiên quyết"),
    ("LLM", "Large Language Model", "Mô hình ngôn ngữ lớn"),
    ("OAuth", "Open Authorization", "Giao thức ủy quyền đăng nhập mở"),
    ("PPO", "Proximal Policy Optimization", "Thuật toán tối ưu chính sách lân cận"),
    ("RBAC", "Role-Based Access Control", "Kiểm soát truy cập dựa trên vai trò"),
    ("RL", "Reinforcement Learning", "Học tăng cường"),
    ("SDLC", "Software Development Life Cycle", "Vòng đời phát triển phần mềm"),
    ("UML", "Unified Modeling Language", "Ngôn ngữ mô hình hóa thống nhất"),
    ("ZPD", "Zone of Proximal Development", "Vùng phát triển gần — mức thử thách vừa sức"),
]


# ---------------------------------------------------------------------------
# Low-level OOXML & formatting helpers
# ---------------------------------------------------------------------------
def _ensure_rfonts(rpr: Any, font_name: str = FONT_NAME) -> None:
    """Force all four OOXML font slots (ascii, hAnsi, cs, eastAsia) consistently."""
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), font_name)


def set_run_font_tnr(
    run: Any,
    size_pt: float = 13,
    *,
    bold: bool = False,
    italic: bool = False,
    color: RGBColor = BLACK,
    underline: bool = False,
) -> Any:
    """Apply consistent Times New Roman typography to a run across all scripts."""
    run.font.name = FONT_NAME
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    run.underline = underline
    run.font.color.rgb = color
    rpr = run._r.get_or_add_rPr()
    _ensure_rfonts(rpr, FONT_NAME)
    # Keep complex-script size synchronized with Latin font size
    sz_val = str(round(size_pt * 2))
    sz_cs = rpr.find(qn("w:szCs"))
    if sz_cs is None:
        sz_cs = OxmlElement("w:szCs")
        rpr.append(sz_cs)
    sz_cs.set(qn("w:val"), sz_val)
    return run


def set_style_font_tnr(
    style: Any,
    size_pt: float,
    *,
    bold: bool = False,
    italic: bool = False,
    color: RGBColor = BLACK,
) -> None:
    """Apply Times New Roman on all 4 font slots of a Word style definition."""
    style.font.name = FONT_NAME
    style.font.size = Pt(size_pt)
    style.font.bold = bold
    style.font.italic = italic
    style.font.color.rgb = color
    rpr = style._element.get_or_add_rPr()
    _ensure_rfonts(rpr, FONT_NAME)
    sz_val = str(round(size_pt * 2))
    for tag in ("w:sz", "w:szCs"):
        el = rpr.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            rpr.append(el)
        el.set(qn("w:val"), sz_val)


def set_doc_defaults_tnr(doc: Document) -> None:
    """Set Times New Roman and Vietnamese-friendly default sizes on w:docDefaults."""
    styles_el = doc.styles.element
    doc_defaults = styles_el.find(qn("w:docDefaults"))
    if doc_defaults is None:
        doc_defaults = OxmlElement("w:docDefaults")
        styles_el.insert(0, doc_defaults)
    rpr_default = doc_defaults.find(qn("w:rPrDefault"))
    if rpr_default is None:
        rpr_default = OxmlElement("w:rPrDefault")
        doc_defaults.insert(0, rpr_default)
    rpr = rpr_default.find(qn("w:rPr"))
    if rpr is None:
        rpr = OxmlElement("w:rPr")
        rpr_default.append(rpr)
    _ensure_rfonts(rpr, FONT_NAME)
    for tag in ("w:sz", "w:szCs"):
        el = rpr.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            rpr.append(el)
        el.set(qn("w:val"), "26")  # 13 pt


def enable_update_fields(doc: Document) -> None:
    """Ensure Word prompts/updates TOC, LOT, LOF, and PAGE fields on open."""
    settings = doc.settings.element
    existing = settings.find(qn("w:updateFields"))
    if existing is None:
        existing = OxmlElement("w:updateFields")
        settings.append(existing)
    existing.set(qn("w:val"), "true")


def configure_page_setup(section: Any) -> None:
    """Apply UTE-UDN A4 page dimensions, margins, and header/footer distances."""
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(3.0)
    section.right_margin = Cm(2.0)
    section.header_distance = Cm(1.6)
    section.footer_distance = Cm(1.6)
    existing_borders = section._sectPr.find(qn("w:pgBorders"))
    if existing_borders is not None:
        section._sectPr.remove(existing_borders)
    section.different_first_page_header_footer = False


def _insert_sectpr_child(sect_pr: Any, child: Any, after_tags: tuple[str, ...]) -> None:
    """Insert a child into w:sectPr respecting CT_SectPr schema ordering."""
    existing = sect_pr.find(child.tag)
    if existing is not None:
        sect_pr.remove(existing)
    insert_idx = 0
    for idx, el in enumerate(sect_pr):
        if el.tag in after_tags:
            insert_idx = idx + 1
    sect_pr.insert(insert_idx, child)


def set_page_number_format(section: Any, fmt: str, start: int = 1) -> None:
    """Configure section page numbering format (e.g. lowerRoman, decimal)."""
    sect_pr = section._sectPr
    pg_num_type = OxmlElement("w:pgNumType")
    pg_num_type.set(qn("w:fmt"), fmt)
    pg_num_type.set(qn("w:start"), str(start))
    _insert_sectpr_child(
        sect_pr,
        pg_num_type,
        after_tags=(
            qn("w:pgSz"),
            qn("w:pgMar"),
            qn("w:paperSrc"),
            qn("w:pgBorders"),
            qn("w:lnNumType"),
        ),
    )


def set_section_first_page_border(section: Any) -> None:
    """Add an academic double-line border to the main cover page (first page of Section 1)."""
    pg_borders = parse_xml(
        f'<w:pgBorders {nsdecls("w")} w:offsetFrom="page" w:display="firstPage">'
        f'  <w:top w:val="double" w:sz="12" w:space="24" w:color="{BORDER_HEX}"/>'
        f'  <w:left w:val="double" w:sz="12" w:space="24" w:color="{BORDER_HEX}"/>'
        f'  <w:bottom w:val="double" w:sz="12" w:space="24" w:color="{BORDER_HEX}"/>'
        f'  <w:right w:val="double" w:sz="12" w:space="24" w:color="{BORDER_HEX}"/>'
        f"</w:pgBorders>"
    )
    _insert_sectpr_child(
        section._sectPr,
        pg_borders,
        after_tags=(qn("w:pgSz"), qn("w:pgMar"), qn("w:paperSrc")),
    )


def clear_paragraph_format(
    p: Any,
    *,
    align: WD_ALIGN_PARAGRAPH = WD_ALIGN_PARAGRAPH.LEFT,
    space_before: float = 0,
    space_after: float = 0,
    line_spacing: float = 1.0,
    first_line_indent_cm: float = 0,
    keep_with_next: bool = False,
    page_break_before: bool = False,
) -> Any:
    """Reset paragraph formatting explicitly to avoid inheriting Normal's indent/spacing."""
    pf = p.paragraph_format
    pf.alignment = align
    pf.first_line_indent = Cm(first_line_indent_cm)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(space_before)
    pf.space_after = Pt(space_after)
    if line_spacing == 1.0:
        pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
    else:
        pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
        pf.line_spacing = line_spacing
    pf.keep_with_next = keep_with_next
    pf.page_break_before = page_break_before
    return p


def add_styled_paragraph(
    container: Any,
    text: str = "",
    *,
    style: str | None = None,
    size_pt: float = 13,
    bold: bool = False,
    italic: bool = False,
    color: RGBColor = BLACK,
    align: WD_ALIGN_PARAGRAPH | None = None,
    space_before: float | None = None,
    space_after: float | None = None,
    line_spacing: float | None = None,
    first_line_indent_cm: float | None = None,
    keep_with_next: bool | None = None,
    page_break_before: bool | None = None,
) -> Any:
    """Add a paragraph with explicit Vietnamese-safe Times New Roman runs."""
    p = container.add_paragraph(style=style) if style else container.add_paragraph()
    pf = p.paragraph_format
    if align is not None:
        pf.alignment = align
    if first_line_indent_cm is not None:
        pf.first_line_indent = Cm(first_line_indent_cm)
    if space_before is not None:
        pf.space_before = Pt(space_before)
    if space_after is not None:
        pf.space_after = Pt(space_after)
    if line_spacing is not None:
        if line_spacing == 1.0:
            pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
        else:
            pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
            pf.line_spacing = line_spacing
    if keep_with_next is not None:
        pf.keep_with_next = keep_with_next
    if page_break_before is not None:
        pf.page_break_before = page_break_before
    if text:
        run = p.add_run(text)
        set_run_font_tnr(run, size_pt=size_pt, bold=bold, italic=italic, color=color)
    return p


def add_field(
    paragraph: Any,
    instruction: str,
    *,
    placeholder: str = "",
    size_pt: float = 10,
    bold: bool = False,
    italic: bool = False,
    dirty: bool = True,
) -> None:
    """Insert a complete OOXML complex field (begin / instrText / separate / placeholder / end)."""
    r_begin = paragraph.add_run()
    set_run_font_tnr(r_begin, size_pt=size_pt, bold=bold, italic=italic)
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    if dirty:
        fld_begin.set(qn("w:dirty"), "true")
    r_begin._r.append(fld_begin)

    r_instr = paragraph.add_run()
    set_run_font_tnr(r_instr, size_pt=size_pt, bold=bold, italic=italic)
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {instruction.strip()} "
    r_instr._r.append(instr)

    r_sep = paragraph.add_run()
    set_run_font_tnr(r_sep, size_pt=size_pt, bold=bold, italic=italic)
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    r_sep._r.append(fld_sep)

    if placeholder:
        r_text = paragraph.add_run(placeholder)
        set_run_font_tnr(r_text, size_pt=size_pt, bold=bold, italic=italic)

    r_end = paragraph.add_run()
    set_run_font_tnr(r_end, size_pt=size_pt, bold=bold, italic=italic)
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    r_end._r.append(fld_end)


def set_table_borders(
    table: Any,
    *,
    outer_color: str = BORDER_HEX,
    inner_color: str = BORDER_HEX,
    outer_sz: str = "6",
    inner_sz: str = "4",
    none_all: bool = False,
) -> None:
    """Set OOXML table borders cleanly (full grid or completely borderless)."""
    tbl_pr = table._tbl.tblPr
    existing = tbl_pr.find(qn("w:tblBorders"))
    if existing is not None:
        tbl_pr.remove(existing)
    if none_all:
        xml = (
            f'<w:tblBorders {nsdecls("w")}>'
            '  <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            '  <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            '  <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            '  <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            '  <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            '  <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
            "</w:tblBorders>"
        )
    else:
        xml = (
            f'<w:tblBorders {nsdecls("w")}>'
            f'  <w:top w:val="single" w:sz="{outer_sz}" w:space="0" w:color="{outer_color}"/>'
            f'  <w:left w:val="single" w:sz="{outer_sz}" w:space="0" w:color="{outer_color}"/>'
            f'  <w:bottom w:val="single" w:sz="{outer_sz}" w:space="0" w:color="{outer_color}"/>'
            f'  <w:right w:val="single" w:sz="{outer_sz}" w:space="0" w:color="{outer_color}"/>'
            f'  <w:insideH w:val="single" w:sz="{inner_sz}" w:space="0" w:color="{inner_color}"/>'
            f'  <w:insideV w:val="single" w:sz="{inner_sz}" w:space="0" w:color="{inner_color}"/>'
            "</w:tblBorders>"
        )
    tbl_pr.append(parse_xml(xml))


def set_cell_borders(
    cell: Any,
    *,
    top: tuple[str, str, str] | None = None,
    left: tuple[str, str, str] | None = None,
    bottom: tuple[str, str, str] | None = None,
    right: tuple[str, str, str] | None = None,
) -> None:
    """Set individual borders on a table cell as (val, sz, color) tuples."""
    tc_pr = cell._tc.get_or_add_tcPr()
    existing = tc_pr.find(qn("w:tcBorders"))
    if existing is not None:
        tc_pr.remove(existing)
    parts = [f'<w:tcBorders {nsdecls("w")}>']
    for edge, spec in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        if spec is None:
            parts.append(f'<w:{edge} w:val="none" w:sz="0" w:space="0" w:color="auto"/>')
        else:
            val, sz, color = spec
            parts.append(f'<w:{edge} w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color}"/>')
    parts.append("</w:tcBorders>")
    tc_pr.append(parse_xml("".join(parts)))


def set_cell_shading(cell: Any, fill_hex: str) -> None:
    """Apply background shading color to a table cell."""
    tc_pr = cell._tc.get_or_add_tcPr()
    existing = tc_pr.find(qn("w:shd"))
    if existing is not None:
        tc_pr.remove(existing)
    tc_pr.append(
        parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="{fill_hex}"/>')
    )


def set_cell_margins(cell: Any, *, top: int = 80, bottom: int = 80, left: int = 120, right: int = 120) -> None:
    """Set table cell internal padding in twips (dxa)."""
    tc_pr = cell._tc.get_or_add_tcPr()
    existing = tc_pr.find(qn("w:tcMar"))
    if existing is not None:
        tc_pr.remove(existing)
    tc_pr.append(
        parse_xml(
            f'<w:tcMar {nsdecls("w")}>'
            f'  <w:top w:w="{top}" w:type="dxa"/>'
            f'  <w:left w:w="{left}" w:type="dxa"/>'
            f'  <w:bottom w:w="{bottom}" w:type="dxa"/>'
            f'  <w:right w:w="{right}" w:type="dxa"/>'
            "</w:tcMar>"
        )
    )


def set_table_fixed_widths(table: Any, col_widths_cm: list[float]) -> None:
    """Force fixed table layout and exact column widths in twips."""
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    tbl_pr = table._tbl.tblPr
    tbl_w = tbl_pr.find(qn("w:tblW"))
    total_dxa = sum(round(w * 566.929) for w in col_widths_cm)
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:w"), str(total_dxa))
    tbl_w.set(qn("w:type"), "dxa")

    tbl_layout = tbl_pr.find(qn("w:tblLayout"))
    if tbl_layout is None:
        tbl_layout = OxmlElement("w:tblLayout")
        tbl_pr.append(tbl_layout)
    tbl_layout.set(qn("w:type"), "fixed")

    tbl_grid = table._tbl.find(qn("w:tblGrid"))
    if tbl_grid is not None:
        table._tbl.remove(tbl_grid)
    new_grid = OxmlElement("w:tblGrid")
    for w in col_widths_cm:
        col = OxmlElement("w:gridCol")
        col.set(qn("w:w"), str(round(w * 566.929)))
        new_grid.append(col)
    tbl_pr.addnext(new_grid)

    for row in table.rows:
        for idx, w in enumerate(col_widths_cm):
            cell = row.cells[idx]
            tc_pr = cell._tc.get_or_add_tcPr()
            tc_w = tc_pr.find(qn("w:tcW"))
            if tc_w is None:
                tc_w = OxmlElement("w:tcW")
                tc_pr.append(tc_w)
            tc_w.set(qn("w:w"), str(round(w * 566.929)))
            tc_w.set(qn("w:type"), "dxa")


def mark_repeat_header_row(row: Any) -> None:
    """Repeat table header row across page breaks."""
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:tblHeader")) is None:
        tr_pr.append(OxmlElement("w:tblHeader"))


def prevent_row_split(row: Any) -> None:
    """Keep a table row intact on a single page."""
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:cantSplit")) is None:
        tr_pr.append(OxmlElement("w:cantSplit"))


def add_caption(
    doc: Document,
    label: str,
    title: str,
    *,
    chapter_prefix: int = 1,
    keep_with_next: bool = False,
) -> Any:
    """Add a Caption paragraph using an automatic SEQ field (Bảng / Hình)."""
    p = doc.add_paragraph(style="Caption")
    p.paragraph_format.keep_with_next = keep_with_next
    r1 = p.add_run(f"{label} {chapter_prefix}.")
    set_run_font_tnr(r1, size_pt=13, bold=False)
    add_field(p, f"SEQ {label} \\* ARABIC", placeholder="1", size_pt=13, bold=False, dirty=True)
    r2 = p.add_run(f" {title}")
    set_run_font_tnr(r2, size_pt=13, bold=False)
    return p


def add_cover_divider(doc: Document, width_cm: float = 5.5) -> None:
    """Draw a clean horizontal divider rule on cover pages using a 1-cell borderless table."""
    tbl = doc.add_table(rows=1, cols=1)
    set_table_borders(tbl, none_all=True)
    set_table_fixed_widths(tbl, [width_cm])
    cell = tbl.cell(0, 0)
    set_cell_borders(cell, bottom=("single", "6", BORDER_HEX))
    set_cell_margins(cell, top=0, bottom=0, left=0, right=0)
    p = cell.paragraphs[0]
    clear_paragraph_format(p, align=WD_ALIGN_PARAGRAPH.CENTER, space_before=0, space_after=0)
    set_run_font_tnr(p.add_run(""), size_pt=4)


# ---------------------------------------------------------------------------
# Style configuration
# ---------------------------------------------------------------------------
def build_styles(doc: Document) -> None:
    """Configure all required UTE-UDN Word styles inside doc.styles."""
    set_doc_defaults_tnr(doc)

    # 1. Normal
    normal = doc.styles["Normal"]
    set_style_font_tnr(normal, size_pt=13, bold=False, italic=False)
    pf = normal.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf.first_line_indent = Cm(1.27)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(0)
    pf.space_after = Pt(6)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3

    # 2. Heading 1 (Tên chương)
    h1 = doc.styles["Heading 1"]
    set_style_font_tnr(h1, size_pt=14, bold=True, italic=False)
    pf = h1.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf.first_line_indent = Cm(0)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(0)
    pf.space_after = Pt(24)  # ~2 blank lines after chapter heading
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3
    pf.page_break_before = True
    pf.keep_with_next = True

    # 3. Heading 2 (Mục lớn: 1.1, 1.2...)
    h2 = doc.styles["Heading 2"]
    set_style_font_tnr(h2, size_pt=13, bold=True, italic=False)
    pf = h2.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf.first_line_indent = Cm(0)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(6)
    pf.space_after = Pt(6)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3
    pf.keep_with_next = True

    # 4. Heading 3 (Tiểu mục: 1.1.1, 1.1.2...)
    h3 = doc.styles["Heading 3"]
    set_style_font_tnr(h3, size_pt=13, bold=True, italic=True)
    pf = h3.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf.first_line_indent = Cm(0)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(6)
    pf.space_after = Pt(4)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3
    pf.keep_with_next = True

    # 5. AppendixText (Riêng cho phần Phụ lục)
    if "AppendixText" in doc.styles:
        app_style = doc.styles["AppendixText"]
    else:
        app_style = doc.styles.add_style("AppendixText", WD_STYLE_TYPE.PARAGRAPH)
    app_style.base_style = normal
    set_style_font_tnr(app_style, size_pt=12, bold=False, italic=False)
    pf = app_style.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf.first_line_indent = Cm(1.27)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(0)
    pf.space_after = Pt(6)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3

    # 6. Caption (Chú thích Bảng & Hình)
    caption = doc.styles["Caption"]
    set_style_font_tnr(caption, size_pt=13, bold=False, italic=False)
    pf = caption.paragraph_format
    pf.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf.first_line_indent = Cm(0)
    pf.left_indent = Cm(0)
    pf.right_indent = Cm(0)
    pf.space_before = Pt(6)
    pf.space_after = Pt(6)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.3

    # Ensure Header & Footer styles default to Times New Roman 10 pt with no indent
    for hf_name in ("Header", "Footer"):
        if hf_name in doc.styles:
            hf_style = doc.styles[hf_name]
            set_style_font_tnr(hf_style, size_pt=10, bold=False, italic=False)
            hpf = hf_style.paragraph_format
            hpf.first_line_indent = Cm(0)
            hpf.space_before = Pt(0)
            hpf.space_after = Pt(0)
            hpf.line_spacing_rule = WD_LINE_SPACING.SINGLE


# ---------------------------------------------------------------------------
# Section 1: Front pages (NO page numbering, empty header & footer)
# ---------------------------------------------------------------------------
def _build_cover_page(doc: Document, *, include_approval: bool) -> None:
    """Build either main cover page or subcover page with 2-col borderless info table."""
    add_styled_paragraph(
        doc,
        ORG_NAME,
        size_pt=14,
        bold=False,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=6,
        space_after=2,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        doc,
        UNIVERSITY_NAME,
        size_pt=14,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=2,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        doc,
        FACULTY_NAME,
        size_pt=14,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=6,
        line_spacing=1.2,
    )
    add_cover_divider(doc, width_cm=5.5)

    add_styled_paragraph(
        doc,
        "ĐỒ ÁN TỐT NGHIỆP ĐẠI HỌC",
        size_pt=18,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=78 if not include_approval else 52,
        space_after=10,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        f"NGÀNH: {MAJOR_NAME.upper()}",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=28,
        line_spacing=1.3,
    )

    add_styled_paragraph(
        doc,
        "ĐỀ TÀI:",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=12,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        THESIS_TITLE_VI.upper(),
        size_pt=16,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=10,
        line_spacing=1.4,
    )
    add_styled_paragraph(
        doc,
        f"({THESIS_TITLE_EN})",
        size_pt=12,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=64 if not include_approval else 40,
        line_spacing=1.3,
    )

    info_rows = [
        ("Người hướng dẫn", ADVISOR_PLACEHOLDER),
        ("Sinh viên thực hiện", STUDENT_NAME),
        ("Mã sinh viên", STUDENT_ID),
        ("Lớp", STUDENT_CLASS),
        ("Ngành", MAJOR_NAME),
    ]
    tbl = doc.add_table(rows=len(info_rows), cols=2)
    set_table_borders(tbl, none_all=True)
    set_table_fixed_widths(tbl, [5.8, 9.2])
    for idx, (label, value) in enumerate(info_rows):
        c_left, c_right = tbl.cell(idx, 0), tbl.cell(idx, 1)
        set_cell_margins(c_left, top=60, bottom=60, left=140, right=60)
        set_cell_margins(c_right, top=60, bottom=60, left=60, right=60)
        p_l = c_left.paragraphs[0]
        clear_paragraph_format(p_l, align=WD_ALIGN_PARAGRAPH.LEFT, line_spacing=1.3)
        set_run_font_tnr(p_l.add_run(f"{label}:"), size_pt=13, bold=True)
        p_r = c_right.paragraphs[0]
        clear_paragraph_format(p_r, align=WD_ALIGN_PARAGRAPH.LEFT, line_spacing=1.3)
        set_run_font_tnr(p_r.add_run(value), size_pt=13, bold=(label == "Sinh viên thực hiện"))
        prevent_row_split(tbl.rows[idx])

    if include_approval:
        add_styled_paragraph(
            doc,
            "",
            first_line_indent_cm=0,
            space_before=0,
            space_after=24,
        )
        sign_tbl = doc.add_table(rows=1, cols=2)
        set_table_borders(sign_tbl, none_all=True)
        set_table_fixed_widths(sign_tbl, [8.0, 8.0])
        c_empty, c_sign = sign_tbl.cell(0, 0), sign_tbl.cell(0, 1)
        clear_paragraph_format(c_empty.paragraphs[0], align=WD_ALIGN_PARAGRAPH.CENTER)
        p_title = c_sign.paragraphs[0]
        clear_paragraph_format(p_title, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4, line_spacing=1.3)
        set_run_font_tnr(p_title.add_run("DUYỆT CỦA NGƯỜI HƯỚNG DẪN"), size_pt=13, bold=True)
        add_styled_paragraph(
            c_sign,
            "(Ký và ghi rõ họ tên)",
            size_pt=12,
            italic=True,
            align=WD_ALIGN_PARAGRAPH.CENTER,
            first_line_indent_cm=0,
            space_after=54,
            line_spacing=1.2,
        )
        add_styled_paragraph(
            c_sign,
            ADVISOR_PLACEHOLDER,
            size_pt=12,
            bold=False,
            align=WD_ALIGN_PARAGRAPH.CENTER,
            first_line_indent_cm=0,
            space_after=0,
            line_spacing=1.2,
        )

    add_styled_paragraph(
        doc,
        LOCATION_TIME,
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=98 if not include_approval else 34,
        space_after=0,
        line_spacing=1.2,
    )


def _build_evaluation_sheet(doc: Document, title: str, role_label: str, person_placeholder: str) -> None:
    """Build advisor or reviewer comment sheet with dotted lines and signature block."""
    doc.add_page_break()
    add_styled_paragraph(
        doc,
        title,
        size_pt=14,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=18,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        f"Tên đề tài: {THESIS_TITLE_VI}",
        size_pt=13,
        bold=False,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        first_line_indent_cm=0,
        space_after=6,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        f"Sinh viên thực hiện: {STUDENT_NAME}    —    MSSV: {STUDENT_ID}    —    Lớp: {STUDENT_CLASS}",
        size_pt=13,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_after=6,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        f"{role_label}: {person_placeholder}",
        size_pt=13,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_after=14,
        line_spacing=1.3,
    )

    dots = "." * 92
    for _ in range(16):
        add_styled_paragraph(
            doc,
            dots,
            size_pt=13,
            color=RGBColor(0x66, 0x66, 0x66),
            align=WD_ALIGN_PARAGRAPH.CENTER,
            first_line_indent_cm=0,
            space_before=2,
            space_after=10,
            line_spacing=1.3,
        )

    add_styled_paragraph(
        doc,
        "Điểm đánh giá: ............... / 10  (Bằng chữ: ............................................................)",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_before=8,
        space_after=10,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        "Đề nghị:   ☐ Đồng ý cho bảo vệ trước Hội đồng        ☐ Không đồng ý cho bảo vệ",
        size_pt=13,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_after=24,
        line_spacing=1.3,
    )

    sign_tbl = doc.add_table(rows=1, cols=2)
    set_table_borders(sign_tbl, none_all=True)
    set_table_fixed_widths(sign_tbl, [8.0, 8.0])
    clear_paragraph_format(sign_tbl.cell(0, 0).paragraphs[0])
    c_sig = sign_tbl.cell(0, 1)
    p0 = c_sig.paragraphs[0]
    clear_paragraph_format(p0, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4, line_spacing=1.2)
    set_run_font_tnr(p0.add_run("Đà Nẵng, ngày ...... tháng ...... năm 202..."), size_pt=12, italic=True)
    add_styled_paragraph(
        c_sig,
        role_label.upper(),
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=2,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        c_sig,
        "(Ký và ghi rõ họ tên)",
        size_pt=12,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=56,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        c_sig,
        person_placeholder,
        size_pt=12,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=0,
        line_spacing=1.2,
    )


def _build_abstract_page(doc: Document) -> None:
    """Build 1-page TÓM TẮT with 14 pt bold centered heading and blank line before metadata."""
    doc.add_page_break()
    add_styled_paragraph(
        doc,
        "TÓM TẮT",
        size_pt=14,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=0,
        line_spacing=1.3,
    )
    # 1 blank line as specified
    add_styled_paragraph(doc, "", size_pt=13, first_line_indent_cm=0, space_after=0, line_spacing=1.3)

    meta_items = [
        ("Tên đề tài", THESIS_TITLE_VI),
        ("Sinh viên thực hiện", STUDENT_NAME),
        ("Mã sinh viên", STUDENT_ID),
        ("Lớp", STUDENT_CLASS),
        ("Ngành", MAJOR_NAME),
    ]
    for label, value in meta_items:
        p = doc.add_paragraph()
        clear_paragraph_format(
            p,
            align=WD_ALIGN_PARAGRAPH.JUSTIFY,
            first_line_indent_cm=0,
            space_before=0,
            space_after=4,
            line_spacing=1.3,
        )
        set_run_font_tnr(p.add_run(f"{label}: "), size_pt=13, bold=True)
        set_run_font_tnr(p.add_run(value), size_pt=13, bold=False)

    add_styled_paragraph(
        doc,
        "[Trình bày tóm tắt đồ án tối đa trong 1 trang: nêu rõ bối cảnh và vấn đề đặt ra, "
        "mục tiêu nghiên cứu, giải pháp kiến trúc và thuật toán Học tăng cường Đồ thị (GNN-PPO) "
        "đề xuất, quy trình kiểm thử và kết quả nổi bật đạt được của hệ thống Plumora.]",
        size_pt=13,
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        first_line_indent_cm=1.27,
        space_before=12,
        space_after=6,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        "Từ khóa: Adaptive Learning, Graph Reinforcement Learning, GNN-PPO, Đồ thị tri thức DAG, "
        "Đường cong quên Ebbinghaus.",
        size_pt=13,
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        first_line_indent_cm=0,
        space_before=10,
        space_after=0,
        line_spacing=1.3,
    )


def _build_assignment_placeholder_page(doc: Document) -> None:
    """Leave a clean blank page for pasting the signed NHIỆM VỤ ĐỒ ÁN TỐT NGHIỆP."""
    doc.add_page_break()
    add_styled_paragraph(
        doc,
        "NHIỆM VỤ ĐỒ ÁN TỐT NGHIỆP",
        size_pt=14,
        bold=True,
        color=RGBColor(0x59, 0x59, 0x59),
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=24,
        space_after=8,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        "(Trang trống dành để dán bản gốc tờ Nhiệm vụ Đồ án tốt nghiệp có chữ ký xác nhận "
        "của Khoa Công nghệ Số và Người hướng dẫn. Xóa dòng ghi chú này trước khi in.)",
        size_pt=12,
        italic=True,
        color=RGBColor(0x59, 0x59, 0x59),
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=0,
        line_spacing=1.3,
    )


def build_section_1(doc: Document) -> None:
    """Populate Section 1 (front pages, no page numbering, empty header/footer)."""
    sec1 = doc.sections[0]
    configure_page_setup(sec1)
    set_section_first_page_border(sec1)
    sec1.header.is_linked_to_previous = False
    sec1.footer.is_linked_to_previous = False
    clear_paragraph_format(sec1.header.paragraphs[0])
    clear_paragraph_format(sec1.footer.paragraphs[0])

    _build_cover_page(doc, include_approval=False)
    doc.add_page_break()
    _build_cover_page(doc, include_approval=True)
    _build_evaluation_sheet(
        doc,
        "NHẬN XÉT CỦA NGƯỜI HƯỚNG DẪN",
        "Người hướng dẫn",
        ADVISOR_PLACEHOLDER,
    )
    _build_evaluation_sheet(
        doc,
        "NHẬN XÉT CỦA NGƯỜI PHẢN BIỆN",
        "Người phản biện",
        REVIEWER_PLACEHOLDER,
    )
    _build_abstract_page(doc)
    _build_assignment_placeholder_page(doc)


# ---------------------------------------------------------------------------
# Section 2: Front-matter TOC section (Roman i, ii, iii... centered 10 pt)
# ---------------------------------------------------------------------------
def _add_front_heading(doc: Document, title: str, *, page_break: bool = True) -> None:
    """Add a centered 14 pt bold title for Section 2 pages (kept outside main TOC)."""
    if page_break:
        doc.add_page_break()
    add_styled_paragraph(
        doc,
        title,
        size_pt=14,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_before=0,
        space_after=18,
        line_spacing=1.3,
        keep_with_next=True,
    )


def build_section_2(doc: Document) -> None:
    """Populate Section 2 with Roman page numbering (i, ii, iii...) centered in footer."""
    sec2 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_page_setup(sec2)
    set_page_number_format(sec2, "lowerRoman", start=1)

    sec2.header.is_linked_to_previous = False
    clear_paragraph_format(sec2.header.paragraphs[0])

    sec2.footer.is_linked_to_previous = False
    fp = sec2.footer.paragraphs[0]
    clear_paragraph_format(fp, align=WD_ALIGN_PARAGRAPH.CENTER, space_before=0, space_after=0, line_spacing=1.0)
    add_field(fp, "PAGE", placeholder="i", size_pt=10, dirty=False)

    # 1. LỜI NÓI ĐẦU (lồng ghép Lời cảm ơn) — page i
    _add_front_heading(doc, "LỜI NÓI ĐẦU", page_break=False)
    add_styled_paragraph(
        doc,
        "[Trình bày lý do chọn đề tài, ý nghĩa khoa học và thực tiễn của hệ thống Plumora "
        "trong bối cảnh đào tạo Kỹ sư Phần mềm hiện nay.]",
        size_pt=13,
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        first_line_indent_cm=1.27,
        space_after=6,
        line_spacing=1.3,
    )
    add_styled_paragraph(
        doc,
        "[Lồng ghép Lời cảm ơn chân thành tới Ban Giám hiệu Trường Đại học Sư phạm Kỹ thuật - "
        "Đại học Đà Nẵng, Quý Thầy Cô Khoa Công nghệ Số, Người hướng dẫn "
        f"{ADVISOR_PLACEHOLDER}, gia đình và bạn bè đã hỗ trợ trong suốt quá trình thực hiện đồ án.]",
        size_pt=13,
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
        align=WD_ALIGN_PARAGRAPH.JUSTIFY,
        first_line_indent_cm=1.27,
        space_after=6,
        line_spacing=1.3,
    )

    # 2. CAM ĐOAN — page ii
    _add_front_heading(doc, "CAM ĐOAN", page_break=True)
    add_styled_paragraph(
        doc,
        f'Tôi xin cam đoan toàn bộ nội dung trong quyển báo cáo Đồ án tốt nghiệp đại học với '
        f'đề tài "{THESIS_TITLE_VI}" là kết quả nghiên cứu, thiết kế, xây dựng và thực nghiệm '
        f"của chính tôi dưới sự hướng dẫn của {ADVISOR_PLACEHOLDER}.",
        style="Normal",
    )
    add_styled_paragraph(
        doc,
        "Mọi số liệu thực nghiệm, tài liệu tham khảo, hình ảnh và trích dẫn sử dụng trong báo cáo "
        "đều trung thực, rõ nguồn gốc và tuân thủ đầy đủ các quy định về liêm chính học thuật. "
        "Nếu phát hiện có bất kỳ sự sao chép trái phép nào, tôi xin hoàn toàn chịu trách nhiệm "
        "trước Khoa Công nghệ Số và Nhà trường.",
        style="Normal",
    )
    add_styled_paragraph(doc, "", first_line_indent_cm=0, space_after=18)

    sig_tbl = doc.add_table(rows=1, cols=2)
    set_table_borders(sig_tbl, none_all=True)
    set_table_fixed_widths(sig_tbl, [8.0, 8.0])
    clear_paragraph_format(sig_tbl.cell(0, 0).paragraphs[0])
    c_sig = sig_tbl.cell(0, 1)
    p0 = c_sig.paragraphs[0]
    clear_paragraph_format(p0, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4, line_spacing=1.2)
    set_run_font_tnr(p0.add_run("Đà Nẵng, ngày ...... tháng ...... năm 202..."), size_pt=12, italic=True)
    add_styled_paragraph(
        c_sig,
        "Sinh viên thực hiện",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=2,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        c_sig,
        "(Ký và ghi rõ họ tên)",
        size_pt=12,
        italic=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=56,
        line_spacing=1.2,
    )
    add_styled_paragraph(
        c_sig,
        STUDENT_NAME,
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.CENTER,
        first_line_indent_cm=0,
        space_after=0,
        line_spacing=1.2,
    )

    # 3. MỤC LỤC (TOC \o "1-3" \h \z \u)
    _add_front_heading(doc, "MỤC LỤC", page_break=True)
    p_toc = doc.add_paragraph()
    clear_paragraph_format(p_toc, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=6, line_spacing=1.3)
    add_field(
        p_toc,
        'TOC \\o "1-3" \\h \\z \\u',
        placeholder="Nhấn Ctrl+A sau đó nhấn F9 trong Microsoft Word để cập nhật Mục lục tự động.",
        size_pt=12,
        italic=True,
        dirty=True,
    )

    # 4. DANH SÁCH CÁC BẢNG, HÌNH VẼ (2 fields: Bảng & Hình)
    _add_front_heading(doc, "DANH SÁCH CÁC BẢNG, HÌNH VẼ", page_break=True)
    add_styled_paragraph(
        doc,
        "Danh sách các bảng",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_before=0,
        space_after=6,
        line_spacing=1.3,
        keep_with_next=True,
    )
    p_lot = doc.add_paragraph()
    clear_paragraph_format(p_lot, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=18, line_spacing=1.3)
    add_field(
        p_lot,
        'TOC \\h \\z \\c "Bảng"',
        placeholder="Nhấn Ctrl+A sau đó nhấn F9 trong Microsoft Word để cập nhật Danh sách các bảng.",
        size_pt=12,
        italic=True,
        dirty=True,
    )

    add_styled_paragraph(
        doc,
        "Danh sách các hình vẽ",
        size_pt=13,
        bold=True,
        align=WD_ALIGN_PARAGRAPH.LEFT,
        first_line_indent_cm=0,
        space_before=6,
        space_after=6,
        line_spacing=1.3,
        keep_with_next=True,
    )
    p_lof = doc.add_paragraph()
    clear_paragraph_format(p_lof, align=WD_ALIGN_PARAGRAPH.LEFT, space_after=6, line_spacing=1.3)
    add_field(
        p_lof,
        'TOC \\h \\z \\c "Hình"',
        placeholder="Nhấn Ctrl+A sau đó nhấn F9 trong Microsoft Word để cập nhật Danh sách các hình vẽ.",
        size_pt=12,
        italic=True,
        dirty=True,
    )

    # 5. DANH SÁCH CÁC KÝ HIỆU, CHỮ VIẾT TẮT
    _add_front_heading(doc, "DANH SÁCH CÁC KÝ HIỆU, CHỮ VIẾT TẮT", page_break=True)
    tbl = doc.add_table(rows=1 + len(ABBREVIATIONS), cols=3)
    set_table_borders(tbl, outer_color=BORDER_HEX, inner_color=SOFT_BORDER_HEX, outer_sz="6", inner_sz="4")
    set_table_fixed_widths(tbl, [2.8, 6.2, 7.0])

    headers = ["Chữ viết tắt", "Nguyên văn", "Ý nghĩa"]
    hdr_row = tbl.rows[0]
    mark_repeat_header_row(hdr_row)
    prevent_row_split(hdr_row)
    for idx, label in enumerate(headers):
        cell = hdr_row.cells[idx]
        set_cell_shading(cell, HEADER_FILL_HEX)
        set_cell_margins(cell, top=90, bottom=90, left=100, right=100)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        p = cell.paragraphs[0]
        clear_paragraph_format(p, align=WD_ALIGN_PARAGRAPH.CENTER, line_spacing=1.2)
        set_run_font_tnr(p.add_run(label), size_pt=12, bold=True)

    for r_idx, (abbr, full_en, meaning_vi) in enumerate(ABBREVIATIONS, start=1):
        row = tbl.rows[r_idx]
        prevent_row_split(row)
        vals = (abbr, full_en, meaning_vi)
        aligns = (WD_ALIGN_PARAGRAPH.CENTER, WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.LEFT)
        for c_idx, val in enumerate(vals):
            cell = row.cells[c_idx]
            set_cell_margins(cell, top=65, bottom=65, left=100, right=100)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            clear_paragraph_format(p, align=aligns[c_idx], line_spacing=1.2)
            set_run_font_tnr(p.add_run(val), size_pt=12, bold=(c_idx == 0))


# ---------------------------------------------------------------------------
# Section 3: Main thesis content (Arabic starting at 1, custom Header/Footer)
# ---------------------------------------------------------------------------
def _configure_section_3_header_footer(section: Any) -> None:
    """Configure Section 3 Header (italic 10 pt centered title) and Footer (2-col 10 pt table)."""
    # Header
    section.header.is_linked_to_previous = False
    hp = section.header.paragraphs[0]
    clear_paragraph_format(hp, align=WD_ALIGN_PARAGRAPH.CENTER, space_before=0, space_after=0, line_spacing=1.0)
    set_run_font_tnr(hp.add_run(THESIS_TITLE_VI), size_pt=10, italic=True)

    # Footer: 2-column, 1-row borderless table with thin Top Border
    section.footer.is_linked_to_previous = False
    fp_default = section.footer.paragraphs[0]
    clear_paragraph_format(fp_default, space_before=0, space_after=0, line_spacing=1.0)
    # Remove extra spacing above table by minimizing default empty paragraph height
    ppr = fp_default._p.get_or_add_pPr()
    ppr.append(parse_xml(f'<w:spacing {nsdecls("w")} w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>'))

    tbl = section.footer.add_table(rows=1, cols=2, width=Cm(16.0))
    set_table_borders(tbl, none_all=True)
    set_table_fixed_widths(tbl, [13.5, 2.5])

    c_left, c_right = tbl.cell(0, 0), tbl.cell(0, 1)
    top_border = ("single", "4", MUTED_HEX)
    set_cell_borders(c_left, top=top_border)
    set_cell_borders(c_right, top=top_border)
    set_cell_margins(c_left, top=60, bottom=0, left=0, right=60)
    set_cell_margins(c_right, top=60, bottom=0, left=60, right=0)
    c_left.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    c_right.vertical_alignment = WD_ALIGN_VERTICAL.CENTER

    p_l1 = c_left.paragraphs[0]
    clear_paragraph_format(p_l1, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=0, space_after=0, line_spacing=1.0)
    set_run_font_tnr(p_l1.add_run(f"Sinh viên thực hiện: {STUDENT_NAME}"), size_pt=10)

    p_l2 = c_left.add_paragraph()
    clear_paragraph_format(p_l2, align=WD_ALIGN_PARAGRAPH.LEFT, space_before=0, space_after=0, line_spacing=1.0)
    set_run_font_tnr(p_l2.add_run(f"Người hướng dẫn: {ADVISOR_FOOTER_PLACEHOLDER}"), size_pt=10)

    p_r = c_right.paragraphs[0]
    clear_paragraph_format(p_r, align=WD_ALIGN_PARAGRAPH.RIGHT, space_before=0, space_after=0, line_spacing=1.0)
    add_field(p_r, "PAGE", placeholder="1", size_pt=10, dirty=False)


def _add_heading_1(doc: Document, title: str, *, page_break_before: bool = True) -> Any:
    """Add a Heading 1 paragraph (allow overriding page_break_before on Section 3's first page)."""
    p = doc.add_paragraph(style="Heading 1")
    p.paragraph_format.page_break_before = page_break_before
    set_run_font_tnr(p.add_run(title), size_pt=14, bold=True)
    return p


def _add_heading_2(doc: Document, title: str) -> Any:
    p = doc.add_paragraph(style="Heading 2")
    set_run_font_tnr(p.add_run(title), size_pt=13, bold=True)
    return p


def _add_heading_3(doc: Document, title: str) -> Any:
    p = doc.add_paragraph(style="Heading 3")
    set_run_font_tnr(p.add_run(title), size_pt=13, bold=True, italic=True)
    return p


def _add_sample_table(doc: Document) -> None:
    """Insert a sample Table with SEQ 'Bảng' caption placed ABOVE the table."""
    add_caption(doc, "Bảng", "Mẫu bảng đối chiếu yêu cầu và tiêu chí đánh giá", chapter_prefix=1, keep_with_next=True)
    rows = [
        ("STT", "Hạng mục", "Mô tả yêu cầu"),
        ("1", "Yêu cầu chức năng", "[Điền nội dung mô tả yêu cầu chức năng của hệ thống]"),
        ("2", "Yêu cầu phi chức năng", "[Điền ngưỡng hiệu năng, bảo mật và khả năng mở rộng]"),
    ]
    tbl = doc.add_table(rows=len(rows), cols=3)
    set_table_borders(tbl, outer_color=BORDER_HEX, inner_color=SOFT_BORDER_HEX, outer_sz="6", inner_sz="4")
    set_table_fixed_widths(tbl, [1.8, 4.7, 9.5])
    for r_idx, row_vals in enumerate(rows):
        row = tbl.rows[r_idx]
        prevent_row_split(row)
        if r_idx == 0:
            mark_repeat_header_row(row)
        for c_idx, val in enumerate(row_vals):
            cell = row.cells[c_idx]
            if r_idx == 0:
                set_cell_shading(cell, HEADER_FILL_HEX)
            set_cell_margins(cell, top=75, bottom=75, left=100, right=100)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            align = (
                WD_ALIGN_PARAGRAPH.CENTER
                if r_idx == 0 or c_idx == 0
                else WD_ALIGN_PARAGRAPH.LEFT
            )
            clear_paragraph_format(p, align=align, line_spacing=1.25)
            set_run_font_tnr(p.add_run(val), size_pt=12, bold=(r_idx == 0))


def _add_sample_figure(doc: Document) -> None:
    """Insert a clean sample Figure placeholder box with SEQ 'Hình' caption placed BELOW."""
    tbl = doc.add_table(rows=1, cols=1)
    set_table_borders(tbl, outer_color=SOFT_BORDER_HEX, inner_color=SOFT_BORDER_HEX, outer_sz="6", inner_sz="4")
    set_table_fixed_widths(tbl, [13.5])
    cell = tbl.cell(0, 0)
    set_cell_shading(cell, PLACEHOLDER_FILL_HEX)
    set_cell_margins(cell, top=420, bottom=420, left=180, right=180)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    p = cell.paragraphs[0]
    p.paragraph_format.keep_with_next = True
    clear_paragraph_format(p, align=WD_ALIGN_PARAGRAPH.CENTER, line_spacing=1.3, keep_with_next=True)
    set_run_font_tnr(
        p.add_run("[Khung chèn hình ảnh minh họa — Xóa khung này và chèn ảnh độ phân giải cao]"),
        size_pt=12,
        italic=True,
        color=RGBColor(0x59, 0x59, 0x59),
    )
    add_caption(doc, "Hình", "Mẫu chú thích hình vẽ đặt phía dưới hình", chapter_prefix=1, keep_with_next=False)


def build_section_3(doc: Document) -> None:
    """Populate Section 3 (main thesis chapters, Arabic numbering starting at 1)."""
    sec3 = doc.add_section(WD_SECTION.NEW_PAGE)
    configure_page_setup(sec3)
    set_page_number_format(sec3, "decimal", start=1)
    _configure_section_3_header_footer(sec3)

    # MỞ ĐẦU — override page_break_before=False so Section 3 starts directly on page 1
    _add_heading_1(doc, "MỞ ĐẦU", page_break_before=False)
    for sec_title, hint in [
        ("1. Tính cấp thiết của đề tài", "Trình bày bối cảnh thực tiễn và lý do xây dựng hệ thống Plumora."),
        ("2. Mục tiêu nghiên cứu", "Nêu mục tiêu về hệ thống phần mềm và thuật toán Học tăng cường Đồ thị (GNN-PPO)."),
        ("3. Đối tượng và phạm vi nghiên cứu", "Xác định miền tri thức, môi trường triển khai và giới hạn ngoài phạm vi."),
        ("4. Phương pháp nghiên cứu và quy trình phát triển", "Mô tả quy trình SDLC và phương pháp kiểm chứng thực nghiệm."),
        ("5. Bố cục đồ án", "Tóm tắt nội dung từng chương của quyển báo cáo."),
    ]:
        _add_heading_2(doc, sec_title)
        add_styled_paragraph(doc, f"[{hint}]", style="Normal", italic=True, color=RGBColor(0x40, 0x40, 0x40))

    # Chương 1
    _add_heading_1(doc, "Chương 1: CƠ SỞ LÝ THUYẾT VÀ PHÂN TÍCH YÊU CẦU")
    _add_heading_2(doc, "1.1. Tổng quan về học tập thích ứng và đồ thị tri thức")
    add_styled_paragraph(
        doc,
        "[Trình bày lý thuyết nền tảng về Adaptive Learning, đường cong quên Ebbinghaus, "
        "vùng phát triển gần (ZPD) và cấu trúc đồ thị có hướng không chu trình (DAG).]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )
    _add_heading_3(doc, "1.1.1. Mô hình Học tăng cường Đồ thị (GNN-PPO)")
    add_styled_paragraph(
        doc,
        "[Mô tả nguyên lý truyền thông điệp đồ thị, thuật toán PPO và lọc hành động bất hợp lệ.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )
    _add_heading_2(doc, "1.2. Phân tích yêu cầu hệ thống")
    add_styled_paragraph(
        doc,
        "Dưới đây là mẫu bảng sử dụng chú thích tự động đặt phía trên bảng và mẫu hình minh họa "
        "sử dụng chú thích tự động đặt phía dưới hình để Microsoft Word tự tổng hợp vào Danh sách "
        "các bảng, hình vẽ.",
        style="Normal",
    )
    _add_sample_table(doc)
    add_styled_paragraph(doc, "", first_line_indent_cm=0, space_after=6, line_spacing=1.0)
    _add_sample_figure(doc)

    # Chương 2
    _add_heading_1(doc, "Chương 2: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG")
    _add_heading_2(doc, "2.1. Phân tích quy trình nghiệp vụ và mô hình hóa UML")
    _add_heading_3(doc, "2.1.1. Sơ đồ ca sử dụng (Use Case Diagram)")
    add_styled_paragraph(
        doc,
        "[Chèn sơ đồ Swimlane, Use Case, Activity, Robustness, Sequence và Class Diagram.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )
    _add_heading_2(doc, "2.2. Thiết kế kiến trúc hệ thống và cơ sở dữ liệu")
    add_styled_paragraph(
        doc,
        "[Trình bày kiến trúc 4 microservices, ranh giới bảo mật Sandbox, mô hình giao dịch 3 pha, "
        "sơ đồ ERD và đặc tả chi tiết các bảng trên PostgreSQL 16.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )

    # Chương 3
    _add_heading_1(doc, "Chương 3: XÂY DỰNG CHƯƠNG TRÌNH")
    _add_heading_2(doc, "3.1. Triển khai hạ tầng và cơ sở dữ liệu")
    add_styled_paragraph(
        doc,
        "[Trình bày cấu hình Docker Compose, triển khai thử nghiệm và lược đồ CSDL thực tế.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )
    _add_heading_2(doc, "3.2. Kết quả thực nghiệm mô hình và giao diện hệ thống")
    _add_heading_3(doc, "3.2.1. Đánh giá mô hình GNN-PPO và kiểm thử hệ thống")
    add_styled_paragraph(
        doc,
        "[Chèn bảng kết quả đối sánh, biểu đồ thực nghiệm, ảnh chụp màn hình và bảng tổng hợp kiểm thử.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )

    # KẾT LUẬN
    _add_heading_1(doc, "KẾT LUẬN")
    _add_heading_2(doc, "1. Những kết quả đạt được")
    add_styled_paragraph(
        doc,
        "[Tổng kết các kết quả về lý thuyết, kiến trúc phần mềm, mô hình AI và kiểm thử.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )
    _add_heading_2(doc, "2. Hạn chế và hướng phát triển")
    add_styled_paragraph(
        doc,
        "[Nêu rõ các hạn chế hiện tại và đề xuất hướng mở rộng trong tương lai.]",
        style="Normal",
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )

    # TÀI LIỆU THAM KHẢO
    _add_heading_1(doc, "TÀI LIỆU THAM KHẢO")
    sample_refs = [
        "[1] R. S. Sutton and A. G. Barto, Reinforcement Learning: An Introduction, 2nd ed. MIT Press, 2018.",
        "[2] R. C. Martin, Clean Architecture: A Craftsman's Guide to Software Structure and Design. Prentice Hall, 2017.",
        "[3] J. Schulman et al., \"Proximal Policy Optimization Algorithms,\" arXiv:1707.06347, 2017.",
    ]
    for ref in sample_refs:
        add_styled_paragraph(
            doc,
            ref,
            size_pt=13,
            align=WD_ALIGN_PARAGRAPH.JUSTIFY,
            first_line_indent_cm=0,
            space_before=0,
            space_after=6,
            line_spacing=1.3,
        )

    # PHỤ LỤC (dùng AppendixText 12 pt)
    _add_heading_1(doc, "PHỤ LỤC")
    _add_heading_2(doc, "Phụ lục A: Hướng dẫn cấu hình môi trường và trích đoạn mã nguồn")
    add_styled_paragraph(
        doc,
        "Phần phụ lục sử dụng style riêng AppendixText (Times New Roman, cỡ chữ 12 pt, giãn dòng 1,3, "
        "căn đều hai bên) để trình bày chi tiết cấu hình triển khai, tập lệnh khởi tạo cơ sở dữ liệu "
        "hoặc kết quả thực nghiệm bổ sung.",
        style="AppendixText",
        size_pt=12,
    )
    add_styled_paragraph(
        doc,
        "[Chèn nội dung phụ lục, bảng dữ liệu chi tiết hoặc đoạn mã cấu hình minh họa tại đây.]",
        style="AppendixText",
        size_pt=12,
        italic=True,
        color=RGBColor(0x40, 0x40, 0x40),
    )


def generate_template(output_path: Path) -> Path:
    """Create the complete UTE-UDN graduation thesis Word template."""
    doc = Document()
    build_styles(doc)
    enable_update_fields(doc)
    build_section_1(doc)
    build_section_2(doc)
    build_section_3(doc)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(output_path))
    return output_path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate UTE-UDN graduation thesis Word template (.docx)."
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Output .docx path (default: {DEFAULT_OUTPUT})",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    out = generate_template(args.output.resolve())
    print(f"GENERATED_TEMPLATE: {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
