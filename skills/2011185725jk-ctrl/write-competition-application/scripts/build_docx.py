#!/usr/bin/env python3
"""Build an editable competition proposal or compliance pack DOCX.

Anti-monotony visual design upgrades:
- Neutral paper-and-ink base (white / charcoal / slate / hairlines) + restrained brand accent
- Minimal luxury white-background cover (vertical accent rule, crisp hierarchy, zero heavy banners)
- Magazine-style chapter_header (oversized muted index numeral + dark title + thin short accent rule)
- 5 distinct table styles via block['style']:
    1. 'three_line'        (academic three-line table, pure white, zero vertical lines)
    2. 'editorial_minimal' (charcoal bold header text, ultra-light horizontal hairlines)
    3. 'financial_ledger'  (accounting style: right-aligned figures, double bottom rule totals, negative values in terracotta)
    4. 'matrix_badge'      (soft gray header + semantic status coloring for compliant/pending/high-risk)
    5. 'accent_header'     (restrained solid brand header; use sparingly for <= 1-2 hero tables)
- Semantic multi-hue card_grid & kpi_row (no monochrome green boxes everywhere!)
- Inline 300-DPI diagram support via generate_diagrams.py (8 chart types)
- Clean numbered_list block for editorial product iterations / key takeaways
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Cm, Pt, RGBColor

THEMES: dict[str, dict[str, str]] = {
    "eco_teal": {
        "primary": "1E5E52",
        "secondary": "35638C",
        "accent": "BF7D1F",
        "ink": "1F2937",
        "slate": "5B6573",
        "muted": "7A8696",
        "border": "D6DCE4",
        "paper": "F5F7F9",
        "paper_warm": "FAF9F6",
        "light_bg": "EEF4F2",
        "alt_row": "F7F8FA",
        "text": "26303D",
        "blue": "35638C",
        "indigo": "4B567A",
        "spruce": "216A5A",
        "ochre": "BF7D1F",
        "terra": "B24F3E",
        "callout_warn_bg": "FAF7F1",
        "callout_warn_border": "BF7D1F",
    },
    "academic_blue": {
        "primary": "1E3A5F",
        "secondary": "2E6D7A",
        "accent": "B24F3E",
        "ink": "1E293B",
        "slate": "56657A",
        "muted": "788699",
        "border": "D3DCE6",
        "paper": "F4F6F9",
        "paper_warm": "FAF9F7",
        "light_bg": "EEF3F8",
        "alt_row": "F6F8FA",
        "text": "243040",
        "blue": "2B5B8F",
        "indigo": "4B567A",
        "spruce": "2E6D7A",
        "ochre": "BF7D1F",
        "terra": "B24F3E",
        "callout_warn_bg": "FAF6F3",
        "callout_warn_border": "B24F3E",
    },
    "innovation_red": {
        "primary": "84262B",
        "secondary": "35638C",
        "accent": "BF7D1F",
        "ink": "232326",
        "slate": "5E5A5E",
        "muted": "807A7E",
        "border": "DDD7D8",
        "paper": "F7F5F5",
        "paper_warm": "FAF8F5",
        "light_bg": "F7F0F0",
        "alt_row": "F8F7F7",
        "text": "2A2A2D",
        "blue": "35638C",
        "indigo": "4B567A",
        "spruce": "216A5A",
        "ochre": "BF7D1F",
        "terra": "9E2F34",
        "callout_warn_bg": "FAF7F2",
        "callout_warn_border": "BF7D1F",
    },
}

FONT_PRESETS: dict[str, tuple[str, str]] = {
    "modern_clean": ("Microsoft YaHei", "Microsoft YaHei"),
    "gb_official": ("SimHei", "SimSun"),
}

NEG_NUM_RE = re.compile(r"^[-−]\s*\d")


def hex_rgb(value: str) -> RGBColor:
    value = value.lstrip("#")
    return RGBColor(int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16))


def set_run_font(run, font_name: str, size_pt: float, color_hex: str | None = None, bold: bool = False, italic: bool = False) -> None:
    run.font.name = font_name
    run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    r_pr = run._element.get_or_add_rPr()
    r_fonts = r_pr.find(qn("w:rFonts"))
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        r_fonts.set(qn(attr), font_name)
    if color_hex:
        run.font.color.rgb = hex_rgb(color_hex)


def set_cell_shading(cell, fill_hex: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:shd")):
        tc_pr.remove(old)
    tc_pr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex.lstrip("#")}"/>'))


def set_cell_margins(cell, top: int = 80, bottom: int = 80, left: int = 110, right: int = 110) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:tcMar")):
        tc_pr.remove(old)
    tc_pr.append(parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/><w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/><w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    ))


def set_cell_borders(cell, top: str | None = None, bottom: str | None = None, left: str | None = None, right: str | None = None) -> None:
    """Each side spec is 'sz:color' or 'val:sz:color' (e.g. 'double:6:1F2937')."""
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:tcBorders")):
        tc_pr.remove(old)
    parts = [f'<w:tcBorders {nsdecls("w")}>']
    for side, spec in (("top", top), ("bottom", bottom), ("left", left), ("right", right)):
        if spec is None:
            parts.append(f'<w:{side} w:val="none"/>')
        else:
            tokens = spec.split(":")
            if len(tokens) == 2:
                val, sz, color = "single", tokens[0], tokens[1]
            else:
                val, sz, color = tokens[0], tokens[1], tokens[2]
            parts.append(f'<w:{side} w:val="{val}" w:sz="{sz}" w:space="0" w:color="{color.lstrip("#")}"/>')
    parts.append("</w:tcBorders>")
    tc_pr.append(parse_xml("".join(parts)))


def set_table_fixed_layout(table) -> None:
    tbl_pr = table._tbl.tblPr
    for old in tbl_pr.findall(qn("w:tblLayout")):
        tbl_pr.remove(old)
    tbl_pr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))


def set_table_no_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    for old in tbl_pr.findall(qn("w:tblBorders")):
        tbl_pr.remove(old)
    tbl_pr.append(parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>'
        f'<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
        f'</w:tblBorders>'
    ))


def set_row_cant_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:cantSplit")) is None:
        tr_pr.append(OxmlElement("w:cantSplit"))


def set_row_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    if tr_pr.find(qn("w:tblHeader")) is None:
        tr_pr.append(OxmlElement("w:tblHeader"))


def set_col_width_cm(cell, width_cm: float) -> None:
    cell.width = Cm(width_cm)
    tc_pr = cell._tc.get_or_add_tcPr()
    for old in tc_pr.findall(qn("w:tcW")):
        tc_pr.remove(old)
    dxa = int(round(width_cm * 566.929))
    tc_pr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{dxa}" w:type="dxa"/>'))


def set_para_bottom_border(p, color_hex: str, sz: str = "8") -> None:
    p_pr = p._p.get_or_add_pPr()
    for old in p_pr.findall(qn("w:pBdr")):
        p_pr.remove(old)
    p_pr.append(parse_xml(
        f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="{sz}" w:space="4" w:color="{color_hex.lstrip("#")}"/></w:pBdr>'
    ))


def add_field(p, field_name: str, font_name: str, size_pt: float, color_hex: str) -> None:
    r_begin = p.add_run()
    set_run_font(r_begin, font_name, size_pt, color_hex)
    r_begin._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
    r_instr = p.add_run()
    set_run_font(r_instr, font_name, size_pt, color_hex)
    r_instr._r.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> {field_name} </w:instrText>'))
    r_sep = p.add_run()
    set_run_font(r_sep, font_name, size_pt, color_hex)
    r_sep._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
    r_val = p.add_run("1")
    set_run_font(r_val, font_name, size_pt, color_hex)
    r_end = p.add_run()
    set_run_font(r_end, font_name, size_pt, color_hex)
    r_end._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))


def add_rich_text(p, text: str, font_name: str, size_pt: float, color_hex: str, default_bold: bool = False) -> None:
    parts = text.split("**")
    for idx, chunk in enumerate(parts):
        if not chunk:
            continue
        r = p.add_run(chunk)
        set_run_font(r, font_name, size_pt, color_hex, bold=(default_bold or idx % 2 == 1))


def set_tbl_grid(table, widths_cm: list[float]) -> None:
    tbl = table._tbl
    old_grid = tbl.find(qn("w:tblGrid"))
    if old_grid is not None:
        tbl.remove(old_grid)
    tbl_grid = OxmlElement("w:tblGrid")
    for w in widths_cm:
        gc = OxmlElement("w:gridCol")
        gc.set(qn("w:w"), str(int(round(w * 566.929))))
        tbl_grid.append(gc)
    tbl_pr = tbl.find(qn("w:tblPr"))
    if tbl_pr is not None:
        tbl_pr.addnext(tbl_grid)
    else:
        tbl.insert(0, tbl_grid)
    total_dxa = sum(int(round(w * 566.929)) for w in widths_cm)
    for old in tbl_pr.findall(qn("w:tblW")):
        tbl_pr.remove(old)
    tbl_pr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_dxa}" w:type="dxa"/>'))


def prepare_image_stream(img_path, max_image_px):
    """Orient from EXIF, remove private metadata, preserve line art."""
    from PIL import Image, ImageOps
    with Image.open(img_path) as original:
        photo = original.format == "JPEG"
        im = ImageOps.exif_transpose(original)
        if max_image_px:
            im.thumbnail((max_image_px, max_image_px), Image.Resampling.LANCZOS)
        im = im.convert("RGB" if photo else "RGBA")
        im.info.clear()
        buf = io.BytesIO()
        if photo:
            im.save(buf, format="JPEG", quality=94, optimize=True)
        else:
            im.save(buf, format="PNG", optimize=True)
        buf.seek(0)
        return buf, im.size


def put_picture(p, src, width, height, block):
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(5)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = bool(block.get("caption") or block.get("source"))
    shape = p.add_run().add_picture(src, width=Cm(width), height=Cm(height))
    shape._inline.docPr.set("descr", block.get("alt", block.get("caption", "")))
    if block.get("depth", False):
        props = shape._inline.graphic.graphicData.pic.spPr
        props.append(parse_xml(f'<a:effectLst {nsdecls("a")}><a:outerShdw blurRad="62000" '
                               'dist="29000" dir="5400000" algn="ctr" rotWithShape="0">'
                               '<a:srgbClr val="153758"><a:alpha val="23000"/></a:srgbClr>'
                               '</a:outerShdw></a:effectLst>'))


def credit_links(paragraph, block, theme, font):
    """External hyperlinks only. No linked images or live document fields."""
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    from urllib.parse import urlsplit
    zh = block.get("link_language", "zh") == "zh"
    for key, text in [("source_url", "原图" if zh else "Source"),
                      ("license_url", "许可" if zh else "License")]:
        url = block.get(key)
        if not url:
            continue
        p = urlsplit(url)
        if p.scheme != "https" or not p.hostname or p.username or p.password:
            raise ValueError("Image credits require public HTTPS URLs")
        hyperlink = OxmlElement("w:hyperlink")
        hyperlink.set(qn("r:id"), paragraph.part.relate_to(url, RT.HYPERLINK, is_external=True))
        run = paragraph.add_run("   " + text)
        set_run_font(run, font, 8.5, theme["primary"])
        run.underline = True
        hyperlink.append(run._r)
        paragraph._p.append(hyperlink)


def add_caption(container, block, theme, font):
    for key in ("caption", "source"):
        if not block.get(key):
            continue
        cp = container.add_paragraph()
        cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cp.paragraph_format.space_before = Pt(1)
        cp.paragraph_format.space_after = Pt(4)
        cp.paragraph_format.keep_together = True
        cp.paragraph_format.keep_with_next = key == "caption" and bool(block.get("source"))
        set_run_font(cp.add_run(block[key]), font, 9.2 if key == "caption" else 8.5, theme["slate"])
        if key == "source":
            credit_links(cp, block, theme, font)


def render_figures(doc, block, theme, font, usable_w, base_dir, max_image_px):
    sec = doc.sections[-1]
    max_h = sec.page_height.cm - sec.top_margin.cm - sec.bottom_margin.cm - 3.0
    pair = block["type"] == "figure_pair"
    items = block["items"] if pair else [block]
    if pair and len(items) != 2:
        raise ValueError("figure_pair 需要两张可比图片")
    width = usable_w * (.47 if pair else .96)
    prepared = []
    for item in items:
        stream, (w,h) = prepare_image_stream(base_dir / item["path"], max_image_px)
        ratio = w/h
        max_h = min(max_h, float(block.get("max_height_cm", max_h)),
                    min(width, float(item.get("width_cm",width)))/ratio)
        prepared.append((stream,ratio))
    if max_h <= 0:
        raise ValueError("图片可用高度或宽度不足")
    if pair:
        table = doc.add_table(rows=1, cols=2)
        table.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_fixed_layout(table)
        set_table_no_borders(table)
        set_tbl_grid(table, [usable_w/2]*2)
        set_row_cant_split(table.rows[0])
    above = not pair and block.get("caption_position") == "above" and block.get("caption")
    if above:
        add_caption(doc, {"caption": block["caption"]}, theme, font)
        doc.paragraphs[-1].paragraph_format.keep_with_next = True
    for i, (stream,ratio) in enumerate(prepared):
        item = items[i]
        if pair:
            cell = table.cell(0,i)
            set_cell_margins(cell, 30, 65, 30, 65)
            set_col_width_cm(cell, usable_w/2)
            p = cell.paragraphs[0]
        else:
            p = doc.add_paragraph()
        put_picture(p,stream,max_h*ratio,max_h,{"depth":block.get("depth",False), **item})
        if above:
            p.paragraph_format.keep_with_next = bool(block.get("source"))
        if pair:
            add_caption(cell,item,theme,font)
            cell.paragraphs[-1].paragraph_format.keep_with_next = bool(block.get("caption") or block.get("source"))
    add_caption(doc, {**block, "caption": None} if above else block, theme, font)


def semantic_color(role: str | None, theme: dict[str, str]) -> str:
    return {
        "primary": theme["primary"],
        "blue": theme["blue"],
        "indigo": theme["indigo"],
        "spruce": theme["spruce"],
        "teal": theme["spruce"],
        "ochre": theme["ochre"],
        "amber": theme["ochre"],
        "terra": theme["terra"],
        "red": theme["terra"],
        "ink": theme["ink"],
        "neutral": theme["slate"],
    }.get((role or "").lower(), theme["ink"])


def badge_text_color(val: str, theme: dict[str, str]) -> str | None:
    s = val.strip()
    if any(k in s for k in ("合规", "已核验", "官方", "台架", "☑")):
        return theme["spruce"]
    if any(k in s for k in ("高风险", "超限", "亏损", "否")):
        return theme["terra"]
    if any(k in s for k in ("待核", "待补", "待测", "细分", "预测", "规划", "△", "☐")):
        return theme["ochre"]
    return None


def build_cover(doc: Document, spec: dict[str, Any], theme: dict[str, str], h_font: str, b_font: str, usable_w: float) -> None:
    """Luxury minimalist editorial cover — clean white paper, vertical dual accent bar, crisp rules."""
    cover = spec.get("cover", {})
    # Top thin masthead rule
    top_tbl = doc.add_table(rows=1, cols=2)
    top_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_no_borders(top_tbl)
    set_table_fixed_layout(top_tbl)
    set_tbl_grid(top_tbl, [usable_w * 0.72, usable_w * 0.28])
    set_row_cant_split(top_tbl.rows[0])
    c0, c1 = top_tbl.cell(0, 0), top_tbl.cell(0, 1)
    set_col_width_cm(c0, usable_w * 0.72)
    set_col_width_cm(c1, usable_w * 0.28)
    set_cell_borders(c0, top=f"18:{theme['ink']}", bottom=f"4:{theme['border']}")
    set_cell_borders(c1, top=f"18:{theme['accent']}", bottom=f"4:{theme['border']}")
    set_cell_margins(c0, top=110, bottom=90, left=0, right=60)
    set_cell_margins(c1, top=110, bottom=90, left=60, right=0)
    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_after = Pt(0)
    set_run_font(p0.add_run(cover.get("badge", "大学生创新创业竞赛项目申报书")), h_font, 10.0, theme["ink"], bold=True)
    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.space_after = Pt(0)
    set_run_font(p1.add_run(cover.get("edition_tag", "2026")), h_font, 10.0, theme["accent"], bold=True)

    if cover.get("sub_badge"):
        spb = doc.add_paragraph()
        spb.paragraph_format.space_before = Pt(6)
        spb.paragraph_format.space_after = Pt(0)
        set_run_font(spb.add_run(cover["sub_badge"]), b_font, 8.6, theme["muted"])

    # Hero title block with left vertical accent bar (pure white editorial aesthetic!)
    gap = doc.add_paragraph()
    gap.paragraph_format.space_before = Pt(68)
    gap.paragraph_format.space_after = Pt(0)

    hero = doc.add_table(rows=1, cols=1)
    hero.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_no_borders(hero)
    set_table_fixed_layout(hero)
    set_tbl_grid(hero, [usable_w])
    set_row_cant_split(hero.rows[0])
    hc = hero.cell(0, 0)
    set_col_width_cm(hc, usable_w)
    set_cell_borders(hc, left=f"26:{theme['primary']}")
    set_cell_margins(hc, top=40, bottom=40, left=260, right=120)

    if cover.get("track_line"):
        tp = hc.paragraphs[0]
        tp.paragraph_format.space_after = Pt(12)
        set_run_font(tp.add_run(cover["track_line"]), h_font, 10.0, theme["blue"], bold=True)
        title_p = hc.add_paragraph()
    else:
        title_p = hc.paragraphs[0]

    title_p.paragraph_format.space_after = Pt(12)
    title_p.paragraph_format.line_spacing = 1.24
    set_run_font(title_p.add_run(cover.get("title", "项目名称")), h_font, 26, theme["ink"], bold=True)

    if cover.get("subtitle"):
        sub_p = hc.add_paragraph()
        sub_p.paragraph_format.space_after = Pt(10)
        sub_p.paragraph_format.line_spacing = 1.38
        set_run_font(sub_p.add_run(cover["subtitle"]), b_font, 12.2, theme["slate"])

    if cover.get("tagline"):
        tag_p = hc.add_paragraph()
        tag_p.paragraph_format.space_after = Pt(0)
        set_run_font(tag_p.add_run(cover["tagline"]), h_font, 9.4, theme["primary"], bold=True)

    gap2 = doc.add_paragraph()
    gap2.paragraph_format.space_before = Pt(76)
    gap2.paragraph_format.space_after = Pt(0)

    # Clean minimal hairline metadata table (NO filled mint blocks!)
    meta_rows = cover.get("meta", [])
    if meta_rows:
        mt_w1, mt_w2 = 4.0, usable_w - 4.0
        mt = doc.add_table(rows=len(meta_rows), cols=2)
        mt.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(mt)
        set_table_fixed_layout(mt)
        set_tbl_grid(mt, [mt_w1, mt_w2])
        for i, pair in enumerate(meta_rows):
            row = mt.rows[i]
            set_row_cant_split(row)
            k_cell, v_cell = row.cells[0], row.cells[1]
            set_col_width_cm(k_cell, mt_w1)
            set_col_width_cm(v_cell, mt_w2)
            set_cell_margins(k_cell, top=86, bottom=86, left=40, right=120)
            set_cell_margins(v_cell, top=86, bottom=86, left=100, right=40)
            b_top = f"10:{theme['ink']}" if i == 0 else None
            b_bot = f"10:{theme['ink']}" if i == len(meta_rows) - 1 else f"4:{theme['border']}"
            set_cell_borders(k_cell, top=b_top, bottom=b_bot)
            set_cell_borders(v_cell, top=b_top, bottom=b_bot)
            kp = k_cell.paragraphs[0]
            kp.paragraph_format.space_after = Pt(0)
            set_run_font(kp.add_run(str(pair[0])), h_font, 9.6, theme["muted"], bold=True)
            vp = v_cell.paragraphs[0]
            vp.paragraph_format.space_after = Pt(0)
            set_run_font(vp.add_run(str(pair[1])), b_font, 9.8, theme["ink"])

    if cover.get("notice"):
        notice = cover["notice"]
        ng = doc.add_paragraph()
        ng.paragraph_format.space_before = Pt(18)
        ng.paragraph_format.space_after = Pt(4)
        nt = doc.add_table(rows=1, cols=1)
        nt.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(nt)
        set_table_fixed_layout(nt)
        set_tbl_grid(nt, [usable_w])
        set_row_cant_split(nt.rows[0])
        nc = nt.cell(0, 0)
        set_col_width_cm(nc, usable_w)
        set_cell_shading(nc, theme["callout_warn_bg"])
        set_cell_borders(nc, left=f"18:{theme['callout_warn_border']}")
        set_cell_margins(nc, top=80, bottom=80, left=140, right=140)
        np = nc.paragraphs[0]
        np.paragraph_format.space_after = Pt(0)
        set_run_font(np.add_run(notice.get("title", "说明：") + " "), h_font, 8.6, theme["callout_warn_border"], bold=True)
        set_run_font(np.add_run(notice.get("text", "")), b_font, 8.6, theme["text"])

    if cover.get("footer_date"):
        fp = doc.add_paragraph()
        fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        fp.paragraph_format.space_before = Pt(28)
        fp.paragraph_format.space_after = Pt(0)
        set_run_font(fp.add_run(cover["footer_date"]), b_font, 9.5, theme["muted"])

    doc.add_page_break()


def add_toc_page(doc: Document, toc: dict[str, Any], theme: dict[str, str], h_font: str, b_font: str, usable_w: float) -> None:
    """Clean white academic/editorial table of contents (zero solid color bars)."""
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    set_run_font(p.add_run("CONTENTS"), h_font, 8.5, theme["accent"], bold=True)

    p2 = doc.add_paragraph()
    p2.paragraph_format.space_before = Pt(0)
    p2.paragraph_format.space_after = Pt(14)
    p2.paragraph_format.keep_with_next = True
    set_run_font(p2.add_run(toc.get("title", "目  录")), h_font, 18, theme["ink"], bold=True)
    set_para_bottom_border(p2, theme["ink"], "12")

    items = toc.get("items", [])
    if items:
        w1, w2, w3 = 1.6, usable_w - 4.2, 2.6
        tbl = doc.add_table(rows=len(items), cols=3)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [w1, w2, w3])
        for i, item in enumerate(items):
            row = tbl.rows[i]
            set_row_cant_split(row)
            is_last = i == len(items) - 1
            b_bot = f"10:{theme['ink']}" if is_last else f"4:{theme['border']}"
            c0, c1, c2 = row.cells[0], row.cells[1], row.cells[2]
            for c, w in ((c0, w1), (c1, w2), (c2, w3)):
                set_col_width_cm(c, w)
                set_cell_borders(c, bottom=b_bot)
                set_cell_margins(c, top=115, bottom=115, left=40, right=60)
                c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p_num = c0.paragraphs[0]
            p_num.paragraph_format.space_after = Pt(0)
            set_run_font(p_num.add_run(item.get("num", "")), h_font, 13.5, theme["border"], bold=True)
            p_tit = c1.paragraphs[0]
            p_tit.paragraph_format.space_after = Pt(2 if item.get("desc") else 0)
            set_run_font(p_tit.add_run(item.get("title", "")), h_font, 10.6, theme["ink"], bold=True)
            if item.get("desc"):
                p_d = c1.add_paragraph()
                p_d.paragraph_format.space_after = Pt(0)
                set_run_font(p_d.add_run(item["desc"]), b_font, 8.2, theme["muted"])
            p_dim = c2.paragraphs[0]
            p_dim.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            p_dim.paragraph_format.space_after = Pt(0)
            set_run_font(p_dim.add_run(item.get("dimension", "")), h_font, 8.6, theme["blue"], bold=True)

    if toc.get("note"):
        np = doc.add_paragraph()
        np.paragraph_format.space_before = Pt(18)
        np.paragraph_format.space_after = Pt(0)
        np.paragraph_format.line_spacing = 1.4
        set_run_font(np.add_run(toc["note"]), b_font, 8.5, theme["muted"])

    doc.add_page_break()


def render_styled_table(
    doc: Document,
    block: dict[str, Any],
    theme: dict[str, str],
    h_font: str,
    b_font: str,
    usable_w: float,
) -> None:
    style = str(block.get("style", "three_line")).lower()
    caption = block.get("caption")
    if caption:
        cp = doc.add_paragraph()
        cp.alignment = WD_ALIGN_PARAGRAPH.LEFT if style in ("three_line", "editorial_minimal", "financial_ledger") else WD_ALIGN_PARAGRAPH.CENTER
        cp.paragraph_format.space_before = Pt(6)
        cp.paragraph_format.space_after = Pt(3)
        cp.paragraph_format.keep_with_next = True
        set_run_font(cp.add_run(caption), h_font, 9.0, theme["ink"], bold=True)

    headers = block.get("headers", [])
    rows = block.get("rows", [])
    if not headers and not rows:
        return
    ncols = len(headers) if headers else len(rows[0])
    raw_widths = block.get("widths")
    widths = [usable_w * float(w) / float(sum(raw_widths)) for w in raw_widths] if (raw_widths and len(raw_widths) == ncols) else [usable_w / ncols] * ncols
    aligns = block.get("aligns", [])
    font_size = float(block.get("font_size", 8.2))
    highlight_rows = {int(x) for x in block.get("highlight_rows", [])}

    def map_align(code: str) -> WD_ALIGN_PARAGRAPH:
        return {"c": WD_ALIGN_PARAGRAPH.CENTER, "r": WD_ALIGN_PARAGRAPH.RIGHT}.get(str(code).lower()[:1], WD_ALIGN_PARAGRAPH.LEFT)

    tbl = doc.add_table(rows=(1 if headers else 0) + len(rows), cols=ncols)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_no_borders(tbl)
    set_table_fixed_layout(tbl)
    set_tbl_grid(tbl, widths)
    keep_table_together = len(rows) <= 6

    row_idx = 0
    if headers:
        hrow = tbl.rows[0]
        set_row_header(hrow)
        set_row_cant_split(hrow)
        for j, htxt in enumerate(headers):
            c = hrow.cells[j]
            set_col_width_cm(c, widths[j])
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(c, top=72, bottom=72, left=76, right=76)
            if style == "accent_header":
                set_cell_shading(c, theme["primary"])
                h_color = "FFFFFF"
            elif style == "three_line":
                set_cell_borders(c, top=f"12:{theme['ink']}", bottom=f"6:{theme['ink']}")
                h_color = theme["ink"]
            elif style == "financial_ledger":
                set_cell_shading(c, theme["paper"])
                set_cell_borders(c, top=f"12:{theme['ink']}", bottom=f"6:{theme['ink']}")
                h_color = theme["ink"]
            elif style == "matrix_badge":
                set_cell_shading(c, theme["paper"])
                set_cell_borders(c, top=f"8:{theme['blue']}", bottom=f"6:{theme['border']}")
                h_color = theme["ink"]
            else:  # editorial_minimal
                set_cell_borders(c, bottom=f"10:{theme['ink']}")
                h_color = theme["ink"]
            p = c.paragraphs[0]
            p.alignment = map_align(aligns[j]) if j < len(aligns) else (WD_ALIGN_PARAGRAPH.CENTER if style == "accent_header" else WD_ALIGN_PARAGRAPH.LEFT)
            p.paragraph_format.space_after = Pt(0)
            if keep_table_together:
                p.paragraph_format.keep_with_next = True
            set_run_font(p.add_run(str(htxt)), h_font, font_size, h_color, bold=True)
        row_idx = 1

    for i, rdata in enumerate(rows):
        row = tbl.rows[row_idx + i]
        set_row_cant_split(row)
        is_last = i == len(rows) - 1
        is_hi = i in highlight_rows
        for j in range(ncols):
            raw_val = str(rdata[j]) if j < len(rdata) else ""
            plain_val = raw_val.replace("**", "").strip()
            c = row.cells[j]
            set_col_width_cm(c, widths[j])
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(c, top=60, bottom=60, left=76, right=76)

            if style == "three_line":
                if is_hi:
                    set_cell_shading(c, theme["paper"])
                set_cell_borders(c, bottom=f"12:{theme['ink']}" if is_last else None)
            elif style == "financial_ledger":
                if is_hi:
                    set_cell_shading(c, theme["paper"])
                b_top = f"4:{theme['slate']}" if is_hi else None
                b_bot = f"double:6:{theme['ink']}" if is_last else (f"4:{theme['slate']}" if is_hi else f"2:{theme['border']}")
                set_cell_borders(c, top=b_top, bottom=b_bot)
            elif style == "matrix_badge":
                if i % 2 == 1:
                    set_cell_shading(c, theme["alt_row"])
                set_cell_borders(c, bottom=f"8:{theme['ink']}" if is_last else f"4:{theme['border']}")
            elif style == "accent_header":
                if i % 2 == 1:
                    set_cell_shading(c, theme["alt_row"])
                set_cell_borders(c, bottom=f"10:{theme['primary']}" if is_last else f"4:{theme['border']}")
            else:  # editorial_minimal
                if is_hi:
                    set_cell_shading(c, theme["paper"])
                set_cell_borders(c, bottom=f"8:{theme['ink']}" if is_last else f"4:{theme['border']}")

            p = c.paragraphs[0]
            p.alignment = map_align(aligns[j]) if j < len(aligns) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.24
            if keep_table_together and not is_last:
                p.paragraph_format.keep_with_next = True

            txt_col = theme["text"]
            if style == "financial_ledger" and NEG_NUM_RE.match(plain_val):
                txt_col = theme["terra"]
            elif style == "matrix_badge" and j == ncols - 1:
                txt_col = badge_text_color(plain_val, theme) or txt_col
            add_rich_text(p, raw_val, b_font, font_size, txt_col, default_bold=(is_hi and style == "financial_ledger"))

    if block.get("note"):
        np = doc.add_paragraph()
        np.paragraph_format.space_before = Pt(2)
        np.paragraph_format.space_after = Pt(5)
        set_run_font(np.add_run(block["note"]), b_font, 7.6, theme["muted"])
    else:
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)


def render_block(
    doc: Document,
    block: dict[str, Any],
    theme: dict[str, str],
    h_font: str,
    b_font: str,
    usable_w: float,
    base_dir: Path,
    max_image_px: int | None,
    active_theme_name: str = "eco_teal",
) -> None:
    btype = block.get("type", "paragraph")

    if btype == "page_break":
        doc.add_page_break()
        return

    if btype == "chapter_header":
        # Magazine/editorial header: large muted numeral + dark ink title + short accent rule on neutral hairline!
        num = str(block.get("num", "")).strip()
        title = str(block.get("text", "")).strip()
        subtitle = str(block.get("subtitle", "")).strip()
        w_num = 1.45 if num else 0.0
        tbl = doc.add_table(rows=1, cols=2 if num else 1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_row_cant_split(tbl.rows[0])
        if num:
            set_tbl_grid(tbl, [w_num, usable_w - w_num])
            cn = tbl.cell(0, 0)
            set_col_width_cm(cn, w_num)
            set_cell_margins(cn, top=40, bottom=55, left=0, right=40)
            set_cell_borders(cn, bottom=f"16:{theme['accent']}")
            cn.vertical_alignment = WD_ALIGN_VERTICAL.BOTTOM
            np = cn.paragraphs[0]
            np.paragraph_format.space_after = Pt(0)
            np.paragraph_format.keep_with_next = True
            set_run_font(np.add_run(num), h_font, 21, "C4CCD6", bold=True)
            ct = tbl.cell(0, 1)
            set_col_width_cm(ct, usable_w - w_num)
        else:
            set_tbl_grid(tbl, [usable_w])
            ct = tbl.cell(0, 0)
            set_col_width_cm(ct, usable_w)
        set_cell_margins(ct, top=40, bottom=65, left=80, right=0)
        set_cell_borders(ct, bottom=f"6:{theme['border']}")
        ct.vertical_alignment = WD_ALIGN_VERTICAL.BOTTOM
        tp = ct.paragraphs[0]
        tp.paragraph_format.space_after = Pt(1.5 if subtitle else 0)
        tp.paragraph_format.keep_with_next = True
        set_run_font(tp.add_run(title), h_font, 14.5, theme["ink"], bold=True)
        if subtitle:
            sp_p = ct.add_paragraph()
            sp_p.paragraph_format.space_after = Pt(0)
            sp_p.paragraph_format.keep_with_next = True
            set_run_font(sp_p.add_run(subtitle), b_font, 7.8, theme["muted"])
        gap = doc.add_paragraph()
        gap.paragraph_format.space_before = Pt(0)
        gap.paragraph_format.space_after = Pt(6)
        gap.paragraph_format.keep_with_next = True
        return

    if btype == "heading1":
        p = doc.add_paragraph(style="Heading 1")
        p.paragraph_format.space_before = Pt(14)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.keep_with_next = True
        set_run_font(p.add_run(block.get("text", "")), h_font, 14.0, theme["ink"], bold=True)
        set_para_bottom_border(p, theme["ink"], "8")
        return

    if btype == "heading2":
        p = doc.add_paragraph(style="Heading 2")
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        set_run_font(p.add_run("— "), h_font, 11.0, theme["accent"], bold=True)
        set_run_font(p.add_run(block.get("text", "")), h_font, 11.0, theme["ink"], bold=True)
        return

    if btype == "heading3":
        p = doc.add_paragraph(style="Heading 3")
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        set_run_font(p.add_run(block.get("text", "")), h_font, 10.0, theme["slate"], bold=True)
        return

    if btype == "paragraph":
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        if block.get("indent", True):
            p.paragraph_format.first_line_indent = Cm(0.74)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(block.get("space_after", 5.5))
        p.paragraph_format.line_spacing = block.get("line_spacing", 1.38)
        add_rich_text(p, block.get("text", ""), b_font, block.get("size", 10.5), theme["text"])
        return

    if btype == "bullets":
        for item in block.get("items", []):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.58)
            p.paragraph_format.first_line_indent = Cm(-0.30)
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(3.0)
            p.paragraph_format.line_spacing = 1.34
            set_run_font(p.add_run("▪  "), h_font, 8.2, theme["accent"], bold=True)
            add_rich_text(p, str(item), b_font, 9.4, theme["text"])
        return

    if btype == "numbered_list":
        # Clean editorial vertical sequence (replaces heavy green callout boxes!)
        title = block.get("title")
        if title:
            tp = doc.add_paragraph()
            tp.paragraph_format.space_before = Pt(6)
            tp.paragraph_format.space_after = Pt(4)
            tp.paragraph_format.keep_with_next = True
            set_run_font(tp.add_run(title), h_font, 9.6, theme["ink"], bold=True)
        items = block.get("items", [])
        if not items:
            return
        w_idx = 1.05
        tbl = doc.add_table(rows=len(items), cols=2)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [w_idx, usable_w - w_idx])
        role_cycle = ["blue", "ochre", "spruce", "indigo"]
        for i, it in enumerate(items):
            row = tbl.rows[i]
            set_row_cant_split(row)
            col = semantic_color(it.get("role") or role_cycle[i % 4], theme)
            is_last = i == len(items) - 1
            c0, c1 = row.cells[0], row.cells[1]
            set_col_width_cm(c0, w_idx)
            set_col_width_cm(c1, usable_w - w_idx)
            set_cell_margins(c0, top=62, bottom=62, left=20, right=40)
            set_cell_margins(c1, top=62, bottom=62, left=60, right=20)
            b_bot = None if is_last else f"4:{theme['border']}"
            set_cell_borders(c0, bottom=b_bot)
            set_cell_borders(c1, bottom=b_bot)
            c0.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            p0 = c0.paragraphs[0]
            p0.paragraph_format.space_after = Pt(0)
            set_run_font(p0.add_run(f"{i + 1:02d}"), h_font, 11.0, col, bold=True)
            p1 = c1.paragraphs[0]
            p1.paragraph_format.space_after = Pt(0)
            p1.paragraph_format.line_spacing = 1.32
            if it.get("title"):
                set_run_font(p1.add_run(str(it["title"]) + "："), h_font, 9.0, theme["ink"], bold=True)
            add_rich_text(p1, str(it.get("text", "")), b_font, 8.9, theme["slate"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return

    if btype == "pull_quote":
        # Minimalist pure-white editorial quote (left thin vertical rule, generous air, zero tinted box!)
        tbl = doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [usable_w])
        set_row_cant_split(tbl.rows[0])
        c = tbl.cell(0, 0)
        set_col_width_cm(c, usable_w)
        set_cell_borders(c, left=f"20:{theme['accent']}")
        set_cell_margins(c, top=70, bottom=70, left=190, right=140)
        if block.get("label"):
            lp = c.paragraphs[0]
            lp.paragraph_format.space_after = Pt(3)
            set_run_font(lp.add_run(str(block["label"])), h_font, 8.0, theme["accent"], bold=True)
            tp = c.add_paragraph()
        else:
            tp = c.paragraphs[0]
        tp.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        tp.paragraph_format.space_after = Pt(0)
        tp.paragraph_format.line_spacing = 1.44
        add_rich_text(tp, str(block.get("text", "")), b_font, 10.2, theme["ink"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(6)
        return

    if btype == "callout":
        tone = block.get("tone", "info")
        bg = theme["callout_warn_bg"] if tone == "warn" else theme["paper"]
        border = theme["callout_warn_border"] if tone == "warn" else theme["slate"]
        tbl = doc.add_table(rows=1, cols=1)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [usable_w])
        set_row_cant_split(tbl.rows[0])
        c = tbl.cell(0, 0)
        set_col_width_cm(c, usable_w)
        set_cell_shading(c, bg)
        set_cell_borders(c, left=f"16:{border}")
        set_cell_margins(c, top=82, bottom=82, left=150, right=140)
        p = c.paragraphs[0]
        p.paragraph_format.space_after = Pt(2 if block.get("text") else 0)
        p.paragraph_format.line_spacing = 1.28
        if block.get("title"):
            set_run_font(p.add_run(block["title"]), h_font, 9.2, border, bold=True)
            if block.get("text"):
                p2 = c.add_paragraph()
                p2.paragraph_format.space_after = Pt(0)
                p2.paragraph_format.line_spacing = 1.32
                add_rich_text(p2, block["text"], b_font, 8.8, theme["text"])
        else:
            add_rich_text(p, block.get("text", ""), b_font, 8.8, theme["text"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return

    if btype == "kpi_row":
        # Clean minimalist stat strip: white ground + thin hairline top + colored numerals (no heavy green boxes!)
        items = block.get("items", [])
        if not items:
            return
        n = len(items)
        col_w = usable_w / n
        tbl = doc.add_table(rows=1, cols=n)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [col_w] * n)
        set_row_cant_split(tbl.rows[0])
        default_roles = ["ink", "spruce", "blue", "ochre"]
        for idx, item in enumerate(items):
            c = tbl.cell(0, idx)
            set_col_width_cm(c, col_w)
            val_col = semantic_color(item.get("role") or default_roles[idx % len(default_roles)], theme)
            set_cell_borders(
                c,
                top=f"12:{val_col}",
                bottom=f"4:{theme['border']}",
                left="18:FFFFFF" if idx > 0 else None,
                right="18:FFFFFF" if idx < n - 1 else None,
            )
            set_cell_margins(c, top=92, bottom=84, left=60, right=60)
            c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            vp = c.paragraphs[0]
            vp.alignment = WD_ALIGN_PARAGRAPH.LEFT
            vp.paragraph_format.space_after = Pt(2)
            set_run_font(vp.add_run(str(item.get("value", ""))), h_font, 15.5, val_col, bold=True)
            lp = c.add_paragraph()
            lp.paragraph_format.space_after = Pt(1)
            set_run_font(lp.add_run(str(item.get("label", ""))), h_font, 8.4, theme["ink"], bold=True)
            if item.get("note"):
                np = c.add_paragraph()
                np.paragraph_format.space_after = Pt(0)
                set_run_font(np.add_run(str(item["note"])), b_font, 7.3, theme["muted"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(6)
        return

    if btype == "card_grid":
        cards = block.get("items", [])
        if not cards:
            return
        cols = min(int(block.get("cols", len(cards))), len(cards))
        rows_n = (len(cards) + cols - 1) // cols
        col_w = usable_w / cols
        tbl = doc.add_table(rows=rows_n, cols=cols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [col_w] * cols)
        role_cycle = ["blue", "spruce", "ochre", "indigo"]
        for r_i in range(rows_n):
            row = tbl.rows[r_i]
            set_row_cant_split(row)
            for c_i in range(cols):
                idx = r_i * cols + c_i
                cell = row.cells[c_i]
                set_col_width_cm(cell, col_w)
                if idx >= len(cards):
                    set_cell_borders(cell)
                    continue
                card = cards[idx]
                top_c = semantic_color(card.get("role") or ("ochre" if card.get("highlight") else role_cycle[idx % len(role_cycle)]), theme)
                set_cell_shading(cell, theme["paper"] if card.get("shaded") else "FFFFFF")
                set_cell_borders(
                    cell,
                    top=f"14:{top_c}",
                    bottom=f"4:{theme['border']}",
                    left="24:FFFFFF" if c_i > 0 else None,
                    right="24:FFFFFF" if c_i < cols - 1 else None,
                )
                set_cell_margins(cell, top=86, bottom=82, left=70, right=70)
                if card.get("tag"):
                    gp = cell.paragraphs[0]
                    gp.paragraph_format.space_after = Pt(2)
                    set_run_font(gp.add_run(str(card["tag"])), h_font, 7.4, top_c, bold=True)
                    hp = cell.add_paragraph()
                else:
                    hp = cell.paragraphs[0]
                hp.paragraph_format.space_after = Pt(3)
                set_run_font(hp.add_run(str(card.get("title", ""))), h_font, 9.5, theme["ink"], bold=True)
                bp = cell.add_paragraph()
                bp.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                bp.paragraph_format.space_after = Pt(0)
                bp.paragraph_format.line_spacing = 1.32
                add_rich_text(bp, str(card.get("text", "")), b_font, 8.3, theme["slate"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(6)
        return

    if btype == "field_box":
        label = block.get("label", "字段")
        text = str(block.get("text", ""))
        max_chars = block.get("max_chars")
        actual = len(text)
        over = isinstance(max_chars, int) and actual > max_chars
        badge = f"当前 {actual} 字符" + (f" / 上限 {max_chars} 字符（{'超限！' if over else '合规'}）" if max_chars else "")
        badge_col = theme["terra"] if over else theme["spruce"]
        tbl = doc.add_table(rows=2, cols=2)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        w1 = usable_w * 0.62
        set_tbl_grid(tbl, [w1, usable_w - w1])
        r0, r1 = tbl.rows[0], tbl.rows[1]
        set_row_cant_split(r0)
        set_row_cant_split(r1)
        c00, c01 = r0.cells[0], r0.cells[1]
        set_col_width_cm(c00, w1)
        set_col_width_cm(c01, usable_w - w1)
        set_cell_shading(c00, theme["paper"])
        set_cell_shading(c01, theme["paper"])
        set_cell_borders(c00, top=f"10:{badge_col}", left=f"4:{theme['border']}", bottom=f"4:{theme['border']}")
        set_cell_borders(c01, top=f"10:{badge_col}", right=f"4:{theme['border']}", bottom=f"4:{theme['border']}")
        set_cell_margins(c00, top=60, bottom=60, left=110, right=60)
        set_cell_margins(c01, top=60, bottom=60, left=60, right=110)
        lp = c00.paragraphs[0]
        lp.paragraph_format.space_after = Pt(0)
        lp.paragraph_format.keep_with_next = True
        set_run_font(lp.add_run(label), h_font, 9.0, theme["ink"], bold=True)
        bp = c01.paragraphs[0]
        bp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        bp.paragraph_format.space_after = Pt(0)
        bp.paragraph_format.keep_with_next = True
        set_run_font(bp.add_run(badge), h_font, 8.0, badge_col, bold=True)
        merged = r1.cells[0].merge(r1.cells[1])
        set_col_width_cm(merged, usable_w)
        set_cell_borders(merged, left=f"4:{theme['border']}", right=f"4:{theme['border']}", bottom=f"6:{theme['ink']}")
        set_cell_margins(merged, top=86, bottom=86, left=120, right=120)
        mp = merged.paragraphs[0]
        mp.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        mp.paragraph_format.space_after = Pt(0)
        mp.paragraph_format.line_spacing = 1.32
        add_rich_text(mp, text, b_font, 8.9, theme["text"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return

    if btype == "checklist":
        caption = block.get("caption")
        if caption:
            cp = doc.add_paragraph()
            cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
            cp.paragraph_format.space_before = Pt(5)
            cp.paragraph_format.space_after = Pt(3)
            cp.paragraph_format.keep_with_next = True
            set_run_font(cp.add_run(caption), h_font, 9.0, theme["ink"], bold=True)
        items = block.get("items", [])
        if not items:
            return
        widths = [1.1, 2.7, usable_w - 6.2, 2.4]
        tbl = doc.add_table(rows=len(items) + 1, cols=4)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, widths)
        keep_together = len(items) <= 8
        hrow = tbl.rows[0]
        set_row_header(hrow)
        set_row_cant_split(hrow)
        for j, txt in enumerate(("状态", "核查项", "核验说明", "责任方/备注")):
            c = hrow.cells[j]
            set_col_width_cm(c, widths[j])
            set_cell_shading(c, theme["paper"])
            set_cell_borders(c, top=f"10:{theme['ink']}", bottom=f"6:{theme['ink']}")
            set_cell_margins(c, top=66, bottom=66, left=70, right=70)
            p = c.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if j in (0, 3) else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_after = Pt(0)
            if keep_together:
                p.paragraph_format.keep_with_next = True
            set_run_font(p.add_run(txt), h_font, 8.2, theme["ink"], bold=True)
        for i, it in enumerate(items):
            row = tbl.rows[i + 1]
            set_row_cant_split(row)
            is_last = i == len(items) - 1
            checked = str(it.get("status", "")).lower() in ("ok", "done", "checked", "pass", "已核验", "☑")
            mark = "☑" if checked else ("△" if str(it.get("status", "")).lower() in ("warn", "partial", "待补") else "☐")
            mark_col = theme["spruce"] if checked else theme["ochre"]
            for j, val in enumerate((mark, str(it.get("item", "")), str(it.get("detail", "")), str(it.get("note", "")))):
                c = row.cells[j]
                set_col_width_cm(c, widths[j])
                set_cell_borders(c, bottom=f"10:{theme['ink']}" if is_last else f"4:{theme['border']}")
                set_cell_margins(c, top=56, bottom=56, left=70, right=70)
                c.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
                p = c.paragraphs[0]
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER if j in (0, 3) else WD_ALIGN_PARAGRAPH.LEFT
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.22
                if keep_together and not is_last:
                    p.paragraph_format.keep_with_next = True
                set_run_font(p.add_run(val), h_font if j == 0 else b_font, 9.0 if j == 0 else 8.0, mark_col if j == 0 else theme["text"], bold=(j == 0))
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return

    if btype == "signature_block":
        items = block.get("items", [])
        if not items:
            return
        cols = min(int(block.get("cols", 2)), len(items))
        rows_n = (len(items) + cols - 1) // cols
        col_w = usable_w / cols
        tbl = doc.add_table(rows=rows_n, cols=cols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_no_borders(tbl)
        set_table_fixed_layout(tbl)
        set_tbl_grid(tbl, [col_w] * cols)
        for r_i in range(rows_n):
            row = tbl.rows[r_i]
            set_row_cant_split(row)
            for c_i in range(cols):
                idx = r_i * cols + c_i
                cell = row.cells[c_i]
                set_col_width_cm(cell, col_w)
                if idx >= len(items):
                    set_cell_borders(cell)
                    continue
                it = items[idx]
                set_cell_borders(cell, top=f"6:{theme['border']}", bottom=f"6:{theme['border']}", left=f"6:{theme['border']}", right=f"6:{theme['border']}")
                set_cell_margins(cell, top=110, bottom=110, left=140, right=140)
                p1 = cell.paragraphs[0]
                p1.paragraph_format.space_after = Pt(18)
                set_run_font(p1.add_run(str(it.get("role", "签署方"))), h_font, 9.2, theme["ink"], bold=True)
                p2 = cell.add_paragraph()
                p2.paragraph_format.space_after = Pt(8)
                set_run_font(p2.add_run(str(it.get("line", "签名 / 公章：______________________"))), b_font, 8.6, theme["text"])
                p3 = cell.add_paragraph()
                p3.paragraph_format.space_after = Pt(0)
                set_run_font(p3.add_run(str(it.get("date", "日    期：______ 年 ____ 月 ____ 日"))), b_font, 8.4, theme["muted"])
        sp = doc.add_paragraph()
        sp.paragraph_format.space_after = Pt(4)
        return

    if btype == "table":
        render_styled_table(doc, block, theme, h_font, b_font, usable_w)
        return

    if btype == "diagram":
        from generate_diagrams import generate_diagram
        dspec = dict(block.get("spec", {}))
        dspec.setdefault("theme", active_theme_name)
        width_cm = min(float(block.get("width_cm", usable_w * 0.96)), usable_w)
        with tempfile.TemporaryDirectory() as td:
            img_file = Path(td) / "diagram.png"
            generate_diagram(dspec, img_file, theme=active_theme_name, font=h_font)
            render_figures(doc, {**block, "type":"figure", "path":str(img_file), "width_cm":width_cm},
                           theme, b_font, usable_w, base_dir, max_image_px)
        return

    if btype in ("figure", "figure_pair"):
        render_figures(doc, block, theme, b_font, usable_w, base_dir, max_image_px)
        return

    raise ValueError(f"未知内容块 {btype}，请核对 build-spec，避免漏排")


def build_document(spec: dict[str, Any], out_path: Path, base_dir: Path) -> None:
    theme_name = spec.get("theme", "eco_teal")
    theme = THEMES.get(theme_name, THEMES["eco_teal"])
    preset_h, preset_b = FONT_PRESETS.get(spec.get("preset", "modern_clean"), FONT_PRESETS["modern_clean"])
    h_font = spec.get("heading_font", preset_h)
    b_font = spec.get("body_font", preset_b)
    max_image_px = spec.get("max_image_px", 2200)

    doc = Document()
    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    margins_in = spec.get("margins_cm", {})
    allow_narrow = bool(spec.get("allow_narrow_margins", False))

    def safe_margin(val: float, default: float) -> float:
        v = float(val if val is not None else default)
        return v if allow_narrow else max(v, 1.5)

    sec.top_margin = Cm(safe_margin(margins_in.get("top"), 1.9))
    sec.bottom_margin = Cm(safe_margin(margins_in.get("bottom"), 1.85))
    sec.left_margin = Cm(safe_margin(margins_in.get("left"), 1.95))
    sec.right_margin = Cm(safe_margin(margins_in.get("right"), 1.95))
    sec.header_distance = Cm(0.95)
    sec.footer_distance = Cm(0.95)
    sec.different_first_page_header_footer = bool(spec.get("cover"))
    usable_w = 21.0 - sec.left_margin.cm - sec.right_margin.cm

    normal = doc.styles["Normal"]
    normal.font.name = b_font
    normal.font.size = Pt(9.6)
    r_pr = normal.element.get_or_add_rPr()
    r_fonts = r_pr.find(qn("w:rFonts"))
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    for attr in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        r_fonts.set(qn(attr), b_font)

    hdr_text = spec.get("header_text", "")
    if hdr_text:
        hp = sec.header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hp.paragraph_format.space_after = Pt(2)
        set_run_font(hp.add_run(hdr_text), b_font, 7.8, theme["muted"])
        set_para_bottom_border(hp, theme["border"], "4")

    ftr_left = spec.get("footer_text", "")
    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fp.paragraph_format.space_before = Pt(2)
    set_run_font(fp.add_run(f"{ftr_left}    ·    " if ftr_left else ""), b_font, 7.8, theme["muted"])
    add_field(fp, "PAGE", b_font, 7.8, theme["slate"])
    set_run_font(fp.add_run(" / "), b_font, 7.8, theme["muted"])
    add_field(fp, "NUMPAGES", b_font, 7.8, theme["muted"])

    core = doc.core_properties
    anonymous = bool(spec.get("anonymous_review", False))
    core.author = "" if anonymous else str(spec.get("author", ""))
    core.last_modified_by = ""
    core.title = "" if anonymous else str(spec.get("doc_title", spec.get("cover", {}).get("title", "")))
    core.comments = ""
    core.subject = "" if anonymous else str(spec.get("subject", ""))

    if spec.get("cover"):
        build_cover(doc, spec, theme, h_font, b_font, usable_w)
    if spec.get("toc"):
        add_toc_page(doc, spec["toc"], theme, h_font, b_font, usable_w)
    for block in spec.get("blocks", []):
        render_block(doc, block, theme, h_font, b_font, usable_w, base_dir, max_image_px, active_theme_name=theme_name)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_path))


def main() -> int:
    parser = argparse.ArgumentParser(description="从 JSON 规范生成编辑杂志级视觉排版 DOCX (v5.0)")
    parser.add_argument("spec", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    spec_path = args.spec.resolve()
    spec = json.loads(spec_path.read_text(encoding="utf-8-sig"))
    build_document(spec, args.output.resolve(), spec_path.parent)
    out = args.output.resolve()
    print(json.dumps({
        "output": str(out),
        "size_mb": round(out.stat().st_size / (1024 * 1024), 2),
        "preset": spec.get("preset", "modern_clean"),
        "status": "built",
    }, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
