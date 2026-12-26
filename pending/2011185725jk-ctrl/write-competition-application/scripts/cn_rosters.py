"""Extract project leads from a small set of verified public award-list layouts.

The caller pins original bytes and handles provenance. These records are never
entry texts. Read only the project and school columns, never the team columns.
"""
from __future__ import annotations

from bisect import bisect_right
from collections import defaultdict
from dataclasses import dataclass
import re

import pymupdf
from lxml import etree


@dataclass(frozen=True)
class _Grid:
    # Point coordinates of the project and school columns in the bound PDFs.
    pages: int
    title: tuple[float, float]
    school: tuple[float, float]
    track: str = ""
    numbered: bool = False


_GRIDS = {
    "cc14": _Grid(24, (79.7, 385.3), (385.3, 515.5), "主体赛"),
    "cc17": _Grid(26, (55, 417), (417, 538)),  # Later pages contain other lists and editions.
    "cc18": _Grid(50, (96, 393), (393, 542), numbered=True),
    "main": _Grid(331, (75.3, 251.9), (335.3, 440.3), "高教主赛道", True),
    "red": _Grid(67, (77.8, 266.5), (332, 425.8), "青年红色筑梦之旅", True),
}
_CUPS = {"cc14": "第十四届", "cc17": "第十七届", "cc18": "第十八届"}
_AWARDS = {
    "cc14": r"主体赛([金银铜]奖)(?:[（(]共\d+项[）)])?",
    "cup": r"([特一二三]等奖)",
    "innovation25": r"([冠亚季]军|[金银铜]奖)",
}


def _grid(layout, page):
    # Read only the header of the initial page for format/edition checks.
    area = pymupdf.Rect(0, 0, page.rect.width, 106)
    header = "".join(page.get_text("text", clip=area).split())
    if layout in _CUPS and _CUPS[layout] in header and "挑战杯" in header:
        return _GRIDS[layout]
    if layout == "innovation25" and "中国国际大学生创新大赛" in header and "2025" in header:
        for name in ("main", "red"):
            if _GRIDS[name].track in header:
                return _GRIDS[name]
    raise ValueError("Unrecognized award-list edition or track")


def _cell(parts):
    value = ""
    for _, _, text in sorted(parts):
        if value and value[-1].isascii() and value[-1].isalnum() and text[0].isascii() and text[0].isalnum():
            value += " "
        value += text
    return re.sub(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])", "", value)


def _rows(page, grid):
    """Use table borders, so multi-line titles stay with the correct school."""
    horizontal, vertical = set(), set()
    for drawing in page.get_cdrawings():
        left, top, right, bottom = drawing["rect"]
        # Several cc14 row rules consist of separate project and school segments.
        if left <= grid.title[0] + 1 and right >= grid.school[0] - 1 and bottom - top < 1:
            horizontal.add(round((top + bottom) / 2, 2))
        if right - left < 1 and bottom - top > 9:
            vertical.add((left + right) / 2)
    borders = sorted(horizontal)
    expected = (*grid.title, *grid.school)
    if len(borders) < 2 or any(not any(abs(x - v) < 2 for v in vertical) for x in expected):
        raise ValueError("Unexpected award-list table boundaries")

    rows = defaultdict(lambda: defaultdict(list))
    # A small allowance at the right edge includes the centered award header
    # on the red track. The name columns begin further to the right.
    clip = pymupdf.Rect(0, 0, grid.school[1] + 6, page.rect.height)
    for block in page.get_text("dict", flags=pymupdf.TEXTFLAGS_TEXT, clip=clip)["blocks"]:
        for line in block.get("lines", ()):
            x, y, r, b = line["bbox"]
            text = "".join(s["text"] for s in line["spans"]).strip()
            if not text:
                continue
            center = (x + r) / 2
            row = bisect_right(borders, (y + b) / 2)
            if abs(center - page.rect.width / 2) < 6:
                rows[row]["center"].append("".join(text.split()))
            if row == 0 or row == len(borders):
                continue
            if x >= grid.title[0] - 2 and r <= grid.title[1] + 2:
                rows[row]["title"].append((y, x, text))
            elif x >= grid.school[0] - 2 and r <= grid.school[1] + 2:
                rows[row]["school"].append((y, x, text))
            elif grid.numbered and r < grid.title[0] and re.fullmatch(r"D?\d+", text):
                rows[row]["number"].append(text)
    for index in sorted(rows):
        yield rows[index]


_LEGACY = {
    # Award, maximum pages, left edge of title (points), first data baseline.
    "cc12_top": ("特等奖", 4, 236, 380),
    "cc12_first": ("一等奖", 11, 243, 380),
    "cc12_second": ("二等奖", 34, 314, 410),
    "cc12_third": ("三等奖", 71, 298, 410),
}
_SCHOOL = re.compile(r"[\u3400-\u9fff]{1,22}(?:大学|学院|学校|研究所|党校|分校|研究院)(?:[（(].{1,5}[)）])?")
# These four documents share a broken character map. Only repair substitutions
# checked against the visible page. Other spelling remains that of the text layer.
_CMAP = str.maketrans({"椊": "植", "夊": "复", "朊": "服"})


def _legacy_rows(page, boundary, start):
    # These PDFs use zero-width glyphs. PyMuPDF's usual span output loses them.
    root = etree.fromstring(page.get_text("xml").encode("utf-8"),
                           parser=etree.XMLParser(no_network=True, resolve_entities=False))
    lines = defaultdict(lambda: [[], []])
    for glyph in root.iter("char"):
        c = glyph.get("c", "")
        x, y = round(float(glyph.get("x"))), round(float(glyph.get("y")))
        if not c.strip() or y >= 770 or (page.number == 0 and y < start):
            continue
        # Occasional punctuation or fallback-font glyphs use a shifted baseline.
        key = next((k for k in range(y - 5, y + 6) if k in lines), y)
        lines[key][int(x >= boundary)].append(c)
    for y in sorted(lines):
        left, right = ("".join(col).translate(_CMAP) for col in lines[y])
        if (left + right).startswith(("自然科学类学术论文", "哲学社会科学类社会调查报告", "（共")):
            continue
        yield left, right


def _legacy(document, layout):
    award, pages, boundary, start = _LEGACY[layout]
    head = "".join(document[0].get_text("text").split())[:90]
    if (len(document) > pages or "第十二届" not in head or "挑战杯" not in head
            or award + "项目获奖" not in head):
        raise ValueError("Unrecognized twelfth-edition award list")
    records = []
    school = title = locator = ""

    def emit():
        if title and _SCHOOL.fullmatch(school):
            records.append({"school": school, "title": title, "award": award, "locator": locator})

    previous_page = -1
    for page in document:
        for left, right in _legacy_rows(page, boundary, start):
            if page.number > previous_page + 1:
                emit()
                school = title = ""
            previous_page = page.number
            if left:
                if (school and not _SCHOOL.fullmatch(school)
                        and left in {"学", "院", "学院", "工程学院", "术大学"}
                        and _SCHOOL.fullmatch(school + left)):
                    school += left  # A wrapped school, possibly on the following page.
                else:
                    emit()
                    school, title, locator = left, "", f"p.{page.number+1}"
            if school:
                title += right
    # The archived third-prize list ends midway through the last title on p.71.
    if not (layout == "cc12_third" and locator == "p.71" and title.endswith("在")):
        emit()
    return records


def extract(data: bytes, layout: str) -> list[dict]:
    """Read only supported lists; locators use one-based PDF file pages."""
    if layout not in (*_CUPS, *_LEGACY, "innovation25"):
        raise ValueError("Unsupported award-list layout")
    if not data.startswith(b"%PDF-") or len(data) > 25_000_000:
        raise ValueError("Invalid award-list PDF")
    pattern = re.compile(_AWARDS.get(layout, _AWARDS["cup"]))
    records = []
    award = ""
    with pymupdf.open(stream=data, filetype="pdf") as document:
        if document.needs_pass or not document.page_count:
            raise ValueError("Unreadable award-list PDF")
        if layout in _LEGACY:
            return _legacy(document, layout)
        grid = _grid(layout, document[0])
        track = grid.track
        for index in range(min(grid.pages, len(document))):
            for cells in _rows(document[index], grid):
                for label in cells["center"]:
                    if layout == "cc14" and "国际邀请赛" in label:
                        return records
                    if layout == "cc18" and "港澳地区" in label:
                        track, award = "港澳地区", ""
                    marker = pattern.fullmatch(label)
                    if marker:
                        award = marker[1]
                if not award or (grid.numbered and not cells["number"]):
                    continue
                title, school = _cell(cells["title"]), _cell(cells["school"])
                if not title or not school or title in {"作品名称", "项目名称", "参赛项目"}:
                    continue
                record = {"title": title, "school": school, "award": award, "locator": f"p.{index+1}"}
                if track:
                    record["track"] = track
                records.append(record)
    return records
