"""Fill only an explicitly selected Word template. Never run Office or alter the source."""
from __future__ import annotations

import hashlib
from io import BytesIO
import json
import math
from pathlib import Path
import re
from zipfile import ZipFile

from docx import Document
from docx.shared import Cm
from docx.text.paragraph import Paragraph
from lxml import etree
from PIL import Image, ImageOps

from docx_xml_utils import (W, PLACEHOLDER_RE, editable_parts, fill_inline, load_part,
                            normalize_key, paragraph_text, paragraphs_by_locator, set_paragraph_text)
from material_download import _image, _office


def local(root, name):
    if (not isinstance(name, str) or any(c in name for c in "\\:\0")
            or any(p in ("", ".", "..") for p in name.split("/"))):
        raise ValueError("Use a relative path inside the supplied folder")
    path = (root / name).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("Missing file or path outside the supplied folder")
    return path


def verified(out, files, role, key, value):
    rows = [r for r in files if r.get(key) == value]
    if not value or len(rows) != 1 or rows[0].get("role") != role:
        raise ValueError(f"Missing or ambiguous {role} selection")
    row = rows[0]
    with local(out, row["path"]).open("rb") as stream:
        data = stream.read(25_000_001)
    if len(data) > 25_000_000 or hashlib.sha256(data).hexdigest() != row.get("sha256"):
        raise ValueError(f"Changed or oversized {role} file")
    return row, data


def distinct(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate mapping key")
    return data


def plain(value):
    if not isinstance(value, (str, int, float)) or not str(value).strip() or re.search(r"{{|}}", str(value)):
        raise ValueError("Expected nonempty text without nested placeholders")
    return str(value)


def fill_text(data, mapping, figures):
    """Use fill_docx's run-preserving primitives, with unambiguous one-to-one bindings."""
    if not isinstance(mapping, dict) or set(mapping) - {"replacements", "paragraphs"}:
        raise ValueError("Unknown field in mapping")
    replacements, locations, markers = {}, {}, {}
    for raw, value in mapping.get("replacements", {}).items():
        key = normalize_key(raw)
        if not key or key in replacements or key in figures:
            raise ValueError("Duplicate text/image key")
        replacements[key] = plain(value)
    for raw, value in mapping.get("paragraphs", {}).items():
        locator = raw.removeprefix("word/")
        if locator in locations:
            raise ValueError("Duplicate paragraph locator")
        locations[locator] = plain(value)
    if not (replacements or figures or locations):
        raise ValueError("No template fields selected")
    seen, used, output = set(), set(), BytesIO()
    with ZipFile(BytesIO(data)) as source, ZipFile(output, "w") as copy:
        parts = set(editable_parts(source.namelist()))
        for info in source.infolist():
            part = info.filename
            raw = source.read(info)
            if part in parts:
                root = load_part(source, part)
                changed = False
                for index, (locator, p) in enumerate(paragraphs_by_locator(root, part).items()):
                    text = paragraph_text(p)
                    if re.search(r"{{|}}", PLACEHOLDER_RE.sub("", text)):
                        raise ValueError(f"Malformed placeholder in {locator}")
                    for match in PLACEHOLDER_RE.finditer(text):
                        key = match[1].strip()
                        if key in seen or locator in locations or key not in replacements and key not in figures:
                            raise ValueError(f"Duplicate, conflicting or unresolved placeholder in {locator}")
                        seen.add(key)
                        if key in figures:
                            if part != "word/document.xml" or match[0] != text.strip():
                                raise ValueError("Picture markers must occupy one standalone body paragraph")
                            markers[index] = figures[key]
                    if locator in locations:
                        set_paragraph_text(p, locations.pop(locator))
                        changed = True
                    elif fill_inline(p, replacements, used):
                        changed = True
                if changed:
                    raw = etree.tostring(root, encoding="UTF-8", xml_declaration=True, standalone=True)
            copy.writestr(info, raw)
    if locations or set(replacements) != used or len(markers) != len(figures):
        raise ValueError("Missing paragraph, text or figure marker")
    return output.getvalue(), markers


def add_figure(doc, node, row, data, config):
    if row.get("eligible") is not True:
        raise ValueError("Figure is not marked eligible")
    parent = node.getparent()
    if (parent.tag not in {W+"body", W+"tc"}
            or any(child.tag not in {W+"pPr", W+"r"} for child in node)
            or any(c.tag not in {W+"rPr", W+"t"} for run in node.findall(W+"r") for c in run)):
        raise ValueError("Use a plain marker paragraph without fields or embedded objects")
    width, height = config.get("width_cm", 12), config.get("max_height_cm", 8)
    if any(type(n) not in (float, int) or not math.isfinite(n) or n <= 0 for n in (width, height)):
        raise ValueError("Figure limits must be positive finite numbers")
    for section in doc.sections:
        if (width > section.page_width.cm - section.left_margin.cm - section.right_margin.cm
                or height + 2 > section.page_height.cm - section.top_margin.cm - section.bottom_margin.cm
                or section._sectPr.xpath('./w:cols[@w:num > 1]')):
            raise ValueError("Image box outside supported single-column page area")
    if parent.tag == W+"tc":
        if (not parent.width or width > parent.width.cm - .5
                or parent.getparent().xpath('./w:trPr/w:trHeight[@w:hRule="exact"]')):
            raise ValueError("Image box exceeds cell width or row has fixed height")
    metadata = _image(data, 0, 0)
    w, h = metadata["width"], metadata["height"]
    if (w, h) != (row.get("width"), row.get("height")):
        raise ValueError("Figure dimensions differ from the source")
    width = min(width, height * w / h)
    caption, source = plain(row.get("caption") or row.get("title")), plain(row.get("source"))
    with Image.open(BytesIO(data)) as im:
        image = ImageOps.exif_transpose(im).convert("RGBA")
        image.info.clear()
        buf = BytesIO()
        image.save(buf, format="PNG")
    p = Paragraph(node, doc).clear()
    p.paragraph_format.keep_together = True
    pic = p.add_run().add_picture(buf, width=Cm(width), height=Cm(width*h/w))
    pic._inline.docPr.set("descr", caption)
    p.add_run("\n" + caption + "\n" + source)


def fill_template(out: Path, files: list[dict], config: dict, base: Path) -> Path:
    out = Path(out).resolve()
    target = out / "filled.docx"
    try:
        if set(config) - {"sha256", "mapping", "figures"}:
            raise ValueError("Unknown template option")
        row, original = verified(out, files, "template", "sha256", config["sha256"])
        if row.get("format") != "docx" or _office(original)["format"] != "docx":
            raise ValueError("Only verified DOCX templates are supported")
        mapping = json.loads(local(Path(base).resolve(), config["mapping"]).read_text(encoding="utf-8-sig"),
                             object_pairs_hook=distinct)
        figures = {}
        for entry in config.get("figures", []):
            key = normalize_key(entry["placeholder"])
            if not key or key in figures or set(entry) - {"id", "placeholder", "width_cm", "max_height_cm"}:
                raise ValueError("Invalid or duplicate figure mapping")
            figures[key] = entry
        data, markers = fill_text(original, mapping, figures)
        if markers:
            doc = Document(BytesIO(data))
            paragraphs = list(doc.element.iter(W+"p"))
            for index, entry in markers.items():
                row, image = verified(out, files, "image", "id", entry["id"])
                add_figure(doc, paragraphs[index], row, image, entry)
            result = BytesIO()
            doc.save(result)
            data = result.getvalue()
        with ZipFile(BytesIO(data)) as archive:
            for part in editable_parts(archive.namelist()):
                if any(re.search(r"{{|}}", paragraph_text(p)) for p in load_part(archive, part).iter(W+"p")):
                    raise ValueError("Unresolved template fields remain")
    except (ValueError, OSError):
        raise
    except Exception as exc:
        raise ValueError("Invalid or unsupported DOCX, mapping or image") from exc
    with target.open("xb") as stream:
        stream.write(data)
    return target
