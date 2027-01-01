"""How many unique ads cover Toronto and Ottawa combined? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from collections import Counter


def analyze(rows, args):
    groups = Counter()
    overlap = []
    for r in rows:
        cities = set(r["cities"].split(",")) - {"?"}
        groups.update(sorted(cities))
        if len(cities) > 1:
            overlap.append(r["id"])
    return dict(by_city=dict(groups), multi_city=overlap,
                located=sum(r["cities"] != "?" for r in rows), total=len(rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id cities".split()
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
