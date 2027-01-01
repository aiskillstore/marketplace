"""Which placements accept a student who is currently enrolled and can start in June? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
import math

def number(value):
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError("Expected a finite nonnegative value")
    return result


def analyze(rows, args):
    return [dict(id=r["id"], start_match=(
        "confirm" if r["start_month"] == "?" else
        "matches" if number(r["start_month"]) == args.month else "other month"),
        enrollment=r["enrollment"]) for r in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--month", type=int, default="6", choices=range(1, 13))
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id start_month enrollment".split()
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
