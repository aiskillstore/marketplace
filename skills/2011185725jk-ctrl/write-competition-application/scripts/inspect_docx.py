#!/usr/bin/env python3
"""Inspect DOCX paragraphs, placeholders, tables, and content controls."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from zipfile import BadZipFile, ZipFile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from docx_xml_utils import (
    NS, PLACEHOLDER_RE, W, editable_parts, load_part, paragraph_text,
    paragraphs_by_locator,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="解析 DOCX 模板并生成稳定的段落定位符")
    parser.add_argument("docx", type=Path)
    parser.add_argument("--out", type=Path, help="JSON 检查结果输出路径")
    parser.add_argument("--text-out", type=Path, help="纯文本输出路径")
    parser.add_argument("--include-empty", action="store_true", help="在 paragraphs 列表中包含空段落")
    args = parser.parse_args()

    try:
        with ZipFile(args.docx) as zf:
            if zf.testzip() is not None:
                raise ValueError("DOCX 压缩包存在损坏条目")
            names = zf.namelist()
            paragraphs = []
            all_placeholders = []
            sdt_count = 0
            legacy_fields = 0
            text_lines = []

            for part in editable_parts(names):
                root = load_part(zf, part)
                sdt_count += len(root.xpath(".//w:sdt", namespaces=NS))
                legacy_fields += len(root.xpath(".//w:fldChar | .//w:fldSimple", namespaces=NS))
                locators = paragraphs_by_locator(root, part)
                for locator, p in locators.items():
                    text = paragraph_text(p)
                    placeholders = [m.group(1).strip() for m in PLACEHOLDER_RE.finditer(text)]
                    all_placeholders.extend({"name": x, "locator": locator} for x in placeholders)
                    in_table = any(a.tag == W + "tc" for a in p.iterancestors())
                    in_sdt = any(a.tag == W + "sdt" for a in p.iterancestors())
                    style = p.xpath("./w:pPr/w:pStyle/@w:val", namespaces=NS)
                    if text or args.include_empty:
                        paragraphs.append({
                            "locator": locator,
                            "part": part,
                            "in_table": in_table,
                            "in_content_control": in_sdt,
                            "style": style[0] if style else None,
                            "text": text,
                            "placeholders": placeholders,
                        })
                    if text:
                        text_lines.append(f"[{locator}] {text}")
    except (BadZipFile, KeyError, ValueError) as exc:
        raise SystemExit(f"无法读取 DOCX：{exc}") from exc

    result = {
        "file": str(args.docx.resolve()),
        "summary": {
            "nonempty_or_selected_paragraphs": len(paragraphs),
            "placeholder_occurrences": len(all_placeholders),
            "unique_placeholders": sorted({x["name"] for x in all_placeholders}),
            "content_controls_sdt": sdt_count,
            "legacy_form_field_markers": legacy_fields,
        },
        "paragraphs": paragraphs,
    }

    rendered = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered, encoding="utf-8")
    else:
        print(rendered)
    if args.text_out:
        args.text_out.parent.mkdir(parents=True, exist_ok=True)
        args.text_out.write_text("\n".join(text_lines) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
