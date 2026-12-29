#!/usr/bin/env python3
"""Validate a max-resume profile.json and list what needs the person's attention.

Usage: python validate_profile.py profile.json [--json]

Checks: valid JSON, required top-level fields, every fact object has a known
status and a source, skills have evidence, dates look like YYYY-MM.
Lists: pending facts, conflicts, forbidden terms, open questions.
Exit 1 on structural errors, 0 otherwise (warnings don't fail).
"""
import argparse, json, re, sys
from pathlib import Path

STATUSES = {"verified", "stated", "pending", "forbidden", "conflict"}
REQUIRED = ["name", "contact", "experience", "projects", "skills", "education"]
DATE = re.compile(r"^\d{4}(-\d{2})?$|^Present$", re.I)


def walk(node, path, facts):
    if isinstance(node, dict):
        if "status" in node and ("text" in node or "source" in node):
            facts.append((path, node))
        for k, v in node.items():
            walk(v, f"{path}.{k}", facts)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            walk(v, f"{path}[{i}]", facts)


try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("profile")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    try:
        d = json.loads(Path(a.profile).read_text(encoding="utf-8"))
    except Exception as e:
        print(f"ERROR: not valid JSON: {e}")
        sys.exit(1)

    errors, warnings = [], []
    for k in REQUIRED:
        if k not in d:
            errors.append(f"missing top-level field: {k}")

    facts = []
    walk(d, "$", facts)
    for path, f in facts:
        if f.get("status") not in STATUSES:
            errors.append(f"{path}: unknown status {f.get('status')!r}")
        if not f.get("source"):
            warnings.append(f"{path}: fact has no source")

    for i, e in enumerate(d.get("experience", [])):
        for key in ("startDate", "endDate"):
            v = str(e.get(key, ""))
            if v and not DATE.match(v):
                warnings.append(f"experience[{i}].{key} = {v!r} (expected YYYY-MM or Present)")
        for j, h in enumerate(e.get("highlights", [])):
            if isinstance(h, str):
                warnings.append(f"experience[{i}].highlights[{j}] is a plain string with no source/status")

    skills = d.get("skills", {})
    if isinstance(skills, dict):
        for g, v in skills.items():
            if isinstance(v, dict) and not v.get("evidence"):
                warnings.append(f"skills.{g}: no evidence listed")

    pending = [(p, f.get("text", "")) for p, f in facts if f.get("status") == "pending"]
    conflicts = [(p, f.get("text", "")) for p, f in facts if f.get("status") == "conflict"]
    forbidden = (d.get("rules") or {}).get("forbiddenTerms", [])
    questions = d.get("openQuestions", [])

    out = {"facts": len(facts), "errors": errors, "warnings": warnings,
           "pending": pending, "conflicts": conflicts, "forbiddenTerms": forbidden, "openQuestions": questions}
    if a.json:
        print(json.dumps(out, indent=2, ensure_ascii=False))
    else:
        print(f"facts with status: {len(facts)}")
        for label, items in [("ERRORS", errors), ("warnings", warnings)]:
            if items:
                print(f"{label} ({len(items)}):")
                for x in items[:40]:
                    print(f"  - {x}")
                if len(items) > 40:
                    print(f"  … {len(items) - 40} more")
        for label, items in [("pending (keep off resumes)", pending), ("conflicts (ask the person)", conflicts)]:
            if items:
                print(f"{label}:")
                for p, t in items:
                    print(f"  - {p}: {t}")
        if forbidden:
            print("forbidden terms:", ", ".join(forbidden))
        if questions:
            print("open questions:")
            for q in questions:
                print(f"  - {q}")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
