"""Shared OOXML helpers for template inspection, filling, and blind-review auditing."""
from __future__ import annotations

import re
from pathlib import PurePosixPath
from zipfile import ZipFile
from lxml import etree

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W_NS}
W = f"{{{W_NS}}}"
XML_SPACE = "{http://www.w3.org/XML/1998/namespace}space"
PLACEHOLDER_RE = re.compile(r"\{\{\s*([^{}]+?)\s*\}\}")


def editable_parts(names: list[str]) -> list[str]:
    pattern = re.compile(r"^word/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$")
    return sorted(n for n in names if pattern.match(n))


def audit_extra_parts(names: list[str]) -> list[str]:
    """Parts outside main body text that can leak author/school identities in blind review."""
    pattern = re.compile(
        r"^(?:docProps/[^/]+\.xml|"
        r"word/(?:comments\d*|people|footnotes|endnotes)\.xml|"
        r"word/charts/[^/]+\.xml|"
        r"word/diagrams/[^/]+\.xml)$"
    )
    return sorted(n for n in names if pattern.match(n))


def load_part(zf: ZipFile, name: str) -> etree._Element:
    return etree.fromstring(zf.read(name), parser=etree.XMLParser(resolve_entities=False, no_network=True))


def paragraphs_by_locator(root: etree._Element, part: str) -> dict[str, etree._Element]:
    stem = PurePosixPath(part).stem
    result = {}
    for index, p in enumerate(root.xpath(".//w:p", namespaces=NS), start=1):
        result[f"{stem}:p[{index}]"] = p
    return result


def paragraph_text(p: etree._Element) -> str:
    pieces: list[str] = []
    for node in p.iter():
        if node.tag == W + "t" and node.text:
            pieces.append(node.text)
        elif node.tag == W + "tab":
            pieces.append("\t")
        elif node.tag in (W + "br", W + "cr"):
            pieces.append("\n")
    return "".join(pieces)


def _write_text_with_breaks(parent_run: etree._Element, text: str) -> None:
    """Write text into a run, emitting <w:br/> for literal newlines so Word renders them."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = normalized.split("\n")
    for idx, line in enumerate(lines):
        if idx > 0:
            etree.SubElement(parent_run, W + "br")
        if line or idx == 0:
            t = etree.SubElement(parent_run, W + "t")
            t.text = line
            if line[:1].isspace() or line[-1:].isspace():
                t.set(XML_SPACE, "preserve")


def set_paragraph_text(p: etree._Element, text: str) -> None:
    """Replace visible text while keeping pPr and the first run's formatting.

    Literal newlines are converted to OOXML line breaks (<w:br/>) rather than
    raw '\n' characters inside <w:t> (which Word collapses to whitespace).
    """
    texts = p.xpath(".//w:t", namespaces=NS)
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")

    if texts:
        first_t = texts[0]
        first_run = first_t.getparent()
        # Clear remaining text nodes and line breaks inside subsequent runs only when needed.
        for node in texts[1:]:
            node.text = ""

        if "\n" not in normalized or first_run is None or first_run.tag != W + "r":
            first_t.text = normalized
            if normalized[:1].isspace() or normalized[-1:].isspace():
                first_t.set(XML_SPACE, "preserve")
            else:
                first_t.attrib.pop(XML_SPACE, None)
            return

        # Replace first_t in place with sequence of <w:t> and <w:br/> inside the same run.
        insert_pos = list(first_run).index(first_t)
        first_run.remove(first_t)
        lines = normalized.split("\n")
        for idx, line in enumerate(lines):
            if idx > 0:
                br = etree.Element(W + "br")
                first_run.insert(insert_pos, br)
                insert_pos += 1
            t = etree.Element(W + "t")
            t.text = line
            if line[:1].isspace() or line[-1:].isspace():
                t.set(XML_SPACE, "preserve")
            first_run.insert(insert_pos, t)
            insert_pos += 1
        return

    run = etree.Element(W + "r")
    _write_text_with_breaks(run, normalized)
    p_pr = p.find(W + "pPr")
    if p_pr is not None:
        p_pr.addnext(run)
    else:
        p.insert(0, run)


def normalize_key(key: str) -> str:
    key = key.strip()
    match = PLACEHOLDER_RE.fullmatch(key)
    return match.group(1).strip() if match else key


def fill_inline(p: etree._Element, replacements: dict[str, str], used: set[str]) -> bool:
    """Edit just the placeholder span, including when Word splits it across runs."""
    nodes = [n for n in p.iter(W+"t") if next(n.iterancestors(W+"p"), None) is p]
    values = [n.text or "" for n in nodes]
    text = "".join(values)
    spans = []
    cursor = 0
    for value in values:
        spans.append((cursor, cursor+len(value)))
        cursor += len(value)
    # Reverse order keeps offsets valid for multiple fields in the same text node.
    dirty = set()
    for match in reversed(list(PLACEHOLDER_RE.finditer(text))):
        key = match.group(1).strip()
        if key not in replacements:
            continue
        used.add(key)
        for i, (left, right) in enumerate(spans):
            if left == right or left >= match.end() or right <= match.start():
                continue
            start = max(0, match.start()-left)
            end = min(right, match.end())-left
            value = replacements[key] if left <= match.start() else ""
            values[i] = values[i][:start] + value + values[i][end:]
            dirty.add(i)
    for i in dirty:
        node = nodes[i]
        parent = node.getparent()
        temporary = etree.Element(W + "r")
        _write_text_with_breaks(temporary, values[i])
        index = parent.index(node)
        parent[index:index+1] = list(temporary)
    return bool(dirty)
