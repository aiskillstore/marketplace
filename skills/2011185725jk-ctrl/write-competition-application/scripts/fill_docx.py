#!/usr/bin/env python3
"""Fill placeholders and mapped paragraphs in a copy of a DOCX template."""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from lxml import etree
from docx_xml_utils import (
    PLACEHOLDER_RE, editable_parts, load_part, normalize_key,
    paragraph_text, paragraphs_by_locator, fill_inline, set_paragraph_text,
)


def main() -> int:
    parser = argparse.ArgumentParser(description="按映射填充 DOCX，保留原模板其他压缩包部件")
    parser.add_argument("template", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--mapping", type=Path, required=True)
    parser.add_argument("--allow-unresolved", action="store_true", help="允许遗留占位符，仅返回警告报告")
    args = parser.parse_args()

    if args.template.resolve() == args.output.resolve():
        raise SystemExit("拒绝覆盖模板原件；请指定不同的输出路径。")

    mapping = json.loads(args.mapping.read_text(encoding="utf-8-sig"))
    raw_replacements = mapping.get("replacements", {})
    raw_paragraphs = mapping.get("paragraphs", {})
    replacements = {normalize_key(str(k)): str(v) for k, v in raw_replacements.items()}
    explicit_paragraphs = {str(k): str(v) for k, v in raw_paragraphs.items()}

    changed: dict[str, bytes] = {}
    used_replacements: set[str] = set()
    used_paragraphs: set[str] = set()
    replaced_locators: set[str] = set()
    overridden_locators: list[str] = []

    try:
        with ZipFile(args.template) as zin:
            parts = set(editable_parts(zin.namelist()))
            for part in parts:
                root = load_part(zin, part)
                locators = paragraphs_by_locator(root, part)
                part_changed = False

                for locator, p in locators.items():
                    if fill_inline(p, replacements, used_replacements):
                        replaced_locators.add(locator)
                        part_changed = True

                for locator, value in explicit_paragraphs.items():
                    if not locator.startswith(f"{part[:-4]}:") and not locator.startswith(f"{Path(part).stem}:"):
                        continue
                    target_locator = locator if locator in locators else f"{Path(part).stem}:{locator.split(':', 1)[1]}"
                    if target_locator not in locators:
                        continue
                    if target_locator in replaced_locators:
                        overridden_locators.append(locator)
                    set_paragraph_text(locators[target_locator], value)
                    used_paragraphs.add(locator)
                    part_changed = True

                # Resolve intentionally nested placeholders once.
                for locator, p in locators.items():
                    if replacements and fill_inline(p, replacements, used_replacements):
                        part_changed = True

                if part_changed:
                    changed[part] = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone="yes")

            unknown_locators = sorted(set(explicit_paragraphs) - used_paragraphs)
            args.output.parent.mkdir(parents=True, exist_ok=True)
            fd, temp_name = tempfile.mkstemp(prefix=args.output.stem + "-", suffix=".docx", dir=args.output.parent)
            os.close(fd)
            temp_path = Path(temp_name)
            try:
                with ZipFile(temp_path, "w", ZIP_DEFLATED) as zout:
                    for info in zin.infolist():
                        data = changed.get(info.filename, zin.read(info.filename))
                        zout.writestr(info, data)
                with ZipFile(temp_path) as check:
                    if check.testzip() is not None:
                        raise ValueError("输出 DOCX 校验失败")
                os.replace(temp_path, args.output)
            finally:
                if temp_path.exists():
                    temp_path.unlink()
    except (BadZipFile, KeyError, json.JSONDecodeError) as exc:
        raise SystemExit(f"处理失败：{exc}") from exc

    residual = []
    with ZipFile(args.output) as zf:
        for part in editable_parts(zf.namelist()):
            root = load_part(zf, part)
            for locator, p in paragraphs_by_locator(root, part).items():
                for m in PLACEHOLDER_RE.finditer(paragraph_text(p)):
                    residual.append({"placeholder": m.group(0), "locator": locator})

    report = {
        "output": str(args.output.resolve()),
        "applied_replacements": sorted(used_replacements),
        "unused_replacement_keys": sorted(set(replacements) - used_replacements),
        "applied_paragraphs": sorted(used_paragraphs),
        "overridden_by_paragraph_locator": sorted(set(overridden_locators)),
        "unknown_paragraph_locators": unknown_locators,
        "unresolved_placeholders": residual,
        "passed": not unknown_locators and (args.allow_unresolved or not residual),
    }
    report_path = args.output.with_suffix(".fill-report.json")
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
