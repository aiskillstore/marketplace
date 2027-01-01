"""How did distinct new ads change across two consecutive complete weeks? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from collections import Counter


def analyze(rows, args):
    counts = Counter(r["cohort"] for r in rows)
    if set(counts) - {"previous", "current"}:
        raise ValueError("Resolve missing or invalid cohorts first")
    old, new = counts["previous"], counts["current"]
    return dict(previous=old, current=new, change=new-old,
                percent=round((new-old)*100/old, 2) if old else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id cohort".split()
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
