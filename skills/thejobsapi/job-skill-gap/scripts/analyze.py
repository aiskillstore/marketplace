"""How often is SQL required rather than preferred? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys


def analyze(rows, args):
    def mentions(field):
        return sum(args.skill in r[field].split(",") for r in rows)
    return dict(required=mentions("required"),
                preferred_only=sum(args.skill in r["preferred"].split(",")
                                   and args.skill not in r["required"].split(",") for r in rows),
                incomplete=sum("?" in r.values() for r in rows), ads=len(rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill", type=str, default="SQL")
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id required preferred".split()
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
