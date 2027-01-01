"""Which six-month contracts guarantee at least 30 hours a week? Read reviewed records from stdin. No network access."""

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
    return [dict(id=r["id"], decision=(
        "outside term" if r["term_months"] != "?" and number(r["term_months"]) != args.months
        else "below minimum" if r["guaranteed_hours"] != "?" and number(r["guaranteed_hours"]) < args.hours
        else "confirm" if "?" in r.values() else "meets both"))
        for r in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--months", type=number, default="6")
    parser.add_argument("--hours", type=number, default="30")
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id term_months guaranteed_hours".split()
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
