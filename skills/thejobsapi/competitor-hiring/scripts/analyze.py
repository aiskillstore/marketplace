"""How much of each retailer’s advertising is for engineering? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from collections import Counter


def analyze(rows, args):
    counts = Counter((r["employer"], r["family"]) for r in rows)
    totals = Counter(r["employer"] for r in rows)
    return [dict(employer=e, family=f, ads=n, total=totals[e],
                 percent=round(100 * n / totals[e], 2))
            for (e, f), n in sorted(counts.items())]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id employer family".split()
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
