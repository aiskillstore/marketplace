"""How many ads and distinct cities does each employer have? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from collections import defaultdict


def analyze(rows, args):
    by_name = defaultdict(list)
    for r in rows:
        by_name[r["employer"]].append(r)
    return [dict(employer=e, ads=len(group),
                 cities=sorted({c for r in group for c in r["cities"].split(",") if c != "?"}),
                 missing_city=sum(r["cities"] == "?" for r in group))
            for e, group in sorted(by_name.items())]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id employer cities".split()
    seen = set()
    rows = []
    for item in records:
        if not isinstance(item, dict) or set(item) != set(fields):
            raise ValueError("Expected fields " + ", ".join(fields))
        if any(not isinstance(v, str) or not v.strip() for v in item.values()):
            raise ValueError("Use nonempty strings and ? for missing evidence")
        row = {k: v.strip() for k, v in item.items()}
        if row["id"] == "?" or row["id"] in seen:
            raise ValueError("Supply a distinct known id for each row")
        seen.add(row["id"])
        rows.append(row)
    print(json.dumps(analyze(rows, args), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError) as error:
        sys.exit(str(error))
