#!/usr/bin/env python3
"""Extract numeric statements for human/agent reconciliation; do not infer correctness."""
from __future__ import annotations

import argparse
import csv
import re
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from ingest_materials import extract_docx, extract_pdf

NUMBER_RE = re.compile(
    r"(?<![A-Za-z0-9])[-+]?\d[\d,]*(?:\.\d+)?"
    r"(?:\s*(?:—|–|~|～|-)\s*[-+]?\d[\d,]*(?:\.\d+)?)?"
    r"\s*(?:%|％|个百分点|万元|亿元|万|亿|元|度电|千瓦时|千瓦|公里|千米|米|厘米|毫米|"
    r"kg|g|mg|MW|kW|W|MWh|kWh|Wh|kV|V|A|mA|Hz|MHz|GHz|ms|s|min|h|tCO2e|t|"
    r"L|mL|L/min|mL/min|路|个|台|套|座|桩|枪|人|名|份|项|次|年|月|日|倍)?",
    re.I,
)
UNIT_RE = re.compile(
    r"%|％|个百分点|万元|亿元|公里|kg|MW|kW|MWh|kWh|MHz|GHz|ms|L/min|mL/min|tCO2e|路|台|套|座|桩|枪|人|名|份|项|次|倍",
    re.I,
)
YEAR_ONLY_RE = re.compile(r"^(?:19|20)\d{2}(?:\s*年)?$")


def units_from_text(text: str) -> str:
    return "、".join(dict.fromkeys(m.group(0) for m in UNIT_RE.finditer(text)))


def claims_from_text(text: str, extension: str, include_years: bool) -> list[dict]:
    claims: list[dict] = []
    if extension == ".docx":
        units = []
        for line in text.splitlines():
            match = re.match(r"\[([^]]+)](?:\[表])?\s*(.*)", line)
            if match and match.group(2).strip():
                units.append((match.group(1), match.group(2).strip()))
    else:
        units = []
        page = None
        buffer: list[str] = []
        for line in text.splitlines() + ["===== PDF PAGE END ====="]:
            marker = re.match(r"===== PDF PAGE (\d+) =====", line)
            if marker or line.startswith("===== PDF PAGE END"):
                if buffer:
                    joined = re.sub(r"\s+", "", "".join(buffer))
                    for segment in re.split(r"(?<=[。！？；])", joined):
                        if segment.strip():
                            units.append((f"page:{page}", segment.strip()))
                    buffer = []
                if marker:
                    page = int(marker.group(1))
            elif line.strip():
                buffer.append(line.strip())
    for locator, statement in units:
        if len(statement) < 6 or not re.search(r"\d", statement):
            continue
        numbers = [m.group(0).strip() for m in NUMBER_RE.finditer(statement)]
        numbers = [n for n in numbers if n and not re.fullmatch(r"[-+]?", n)]
        if not include_years and numbers and all(YEAR_ONLY_RE.match(n) for n in numbers):
            continue
        claims.append({
            "locator": locator,
            "statement": statement,
            "numbers": " | ".join(numbers),
            "unit_hints": units_from_text(statement),
            "linked_metric_ids": "",
            "review_status": "unreviewed",
            "review_note": "",
        })
    return claims


def main() -> int:
    parser = argparse.ArgumentParser(description="提取 DOCX/PDF 中的数字陈述，供参数表与证据台账逐项核对")
    parser.add_argument("document", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="输出 CSV；不要覆盖人工已填写的复核结果")
    parser.add_argument("--include-years", action="store_true", help="保留仅含年份的陈述")
    args = parser.parse_args()

    if args.out.exists():
        raise SystemExit("拒绝覆盖已有数字复核表；请换用新文件名后合并人工复核结果。")
    extension = args.document.suffix.lower()
    if extension == ".docx":
        text = extract_docx(args.document)["text"]
    elif extension == ".pdf":
        text = extract_pdf(args.document)["text"]
    else:
        raise SystemExit("仅支持 DOCX 或 PDF。")
    claims = claims_from_text(text, extension, args.include_years)
    for index, claim in enumerate(claims, 1):
        claim["claim_id"] = f"N{index:04d}"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    fields = ["claim_id", "locator", "numbers", "unit_hints", "linked_metric_ids", "review_status", "review_note", "statement"]
    with args.out.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(claims)
    print(f"已提取 {len(claims)} 条数字陈述：{args.out}")
    print("该清单只用于复核，不会自动判断数字真伪或冲突。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
