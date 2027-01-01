"""Can I finish a weekday shift by 18:00 local time? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from datetime import time


def analyze(rows, args):
    def screen(r):
        if "?" in r.values():
            return "confirm"
        start, end = (time.fromisoformat(r[k]) for k in ("start", "end"))
        if end <= start:
            return "check overnight"
        return "fits finish" if end <= args.finish else "late"
    return [dict(id=r["id"], decision=screen(r)) for r in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--finish", type=time.fromisoformat, default="18:00")
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id start end".split()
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
