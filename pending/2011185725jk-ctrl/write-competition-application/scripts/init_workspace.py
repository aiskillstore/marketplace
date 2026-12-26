#!/usr/bin/env python3
"""Initialize a non-destructive competition application & policy-compliance workspace."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

DIRS = ["01_requirements", "02_benchmarks", "03_materials", "04_drafts", "05_output", "06_compliance"]


def write_json_if_missing(path: Path, data: dict) -> None:
    if not path.exists():
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="初始化竞赛申报与政策符合性工作区（不覆盖已有文件）")
    parser.add_argument("root", type=Path)
    parser.add_argument("--competition", default="")
    parser.add_argument("--edition", default="")
    parser.add_argument("--stage", default="")
    parser.add_argument("--track", default="")
    parser.add_argument("--region", default="", help="Applicable country, jurisdiction or qualification route")
    parser.add_argument("--language", default="", help="Required submission language")
    parser.add_argument("--deliverable", action="append", help="Repeat for actual file names or portal fields")
    args = parser.parse_args()

    root = args.root.resolve()
    for name in DIRS:
        (root / name).mkdir(parents=True, exist_ok=True)

    write_json_if_missing(root / "project-brief.json", {
        "competition": args.competition,
        "edition": args.edition,
        "stage": args.stage,
        "school_or_province": "",
        "track": args.track,
        "group": "",
        "category": "",
        "project_name": "",
        "anonymous_review": None,
        "region": args.region,
        "submission_language": args.language,
        "deliverables": args.deliverable or [],
        "deadline_timezone": "",
        "deadline": "",
        "official_template": "",
        "official_notice_url": "",
        "constraints": {
            "page_limit": None,
            "max_chars": None,
            "max_mb": None,
            "forbidden_terms": [],
            "required_terms": []
        },
        "assumptions": []
    })
    write_json_if_missing(root / "evidence-ledger.json", {"facts": []})
    write_json_if_missing(root / "sources.json", {"sources": []})
    write_json_if_missing(root / "content-map.json", {"replacements": {}, "paragraphs": {}})
    write_json_if_missing(root / "review-status.json", {
        "content_review": "pending",
        "numeric_consistency_review": "pending",
        "policy_compliance_review": "pending",
        "visual_review": "pending",
        "review_fingerprint": "",
        "notes": []
    })
    write_json_if_missing(root / "06_compliance" / "portal-fields.json", {
        "fields": []
    })

    csv_templates = {
        "review-map.csv": [
            "id", "basis", "criterion", "points", "source_locator", "section",
            "claim", "evidence_ids", "challenge", "decision"
        ],
        "metric-register.csv": [
            "metric_id", "name", "value", "unit", "scope", "test_conditions",
            "as_of", "history_or_forecast", "evidence_ids", "allowed_variants", "notes"
        ],
        "section-blueprint.csv": [
            "section_id", "official_requirement", "chapter_or_field", "core_claim",
            "evidence_ids", "metric_ids", "current_or_planned", "budget", "status", "notes"
        ],
        "06_compliance/policy-alignment.csv": [
            "id", "policy_doc", "issuer_date", "clause_or_goal",
            "project_action", "measurable_indicator", "evidence_ids", "status", "notes"
        ],
        "requirements-matrix.csv": [
            "id", "item", "requirement", "applies_to", "mandatory",
            "source_url", "source_locator", "status", "notes"
        ],
    }
    for rel, header in csv_templates.items():
        path = root / rel
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("w", encoding="utf-8-sig", newline="") as f:
                csv.writer(f).writerow(header)

    benchmark = root / "02_benchmarks" / "benchmark-notes.md"
    if not benchmark.exists():
        benchmark.write_text(
            "# 往届公开案例调研笔记\n\n"
            "> 区分公开全文（A）、官方项目库（B）、路演展示（C）、获奖名单/新闻（D）和未核实转载（E）；未获得全文不得声称分析过全文。\n\n"
            "| 案例 | 年份/赛事/组别 | 公开程度与来源 | 结构与论证特点 | 证据呈现 | 可借鉴点与不可照搬处 |\n"
            "|---|---|---|---|---|---|\n",
            encoding="utf-8",
        )

    print(json.dumps({"workspace": str(root), "status": "initialized"}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
