"""How many sampled URLs and posting dates were usable? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys


def analyze(rows, args):
    return {key: dict(passed=sum(r[key] == "pass" for r in rows),
                      failed=sum(r[key] == "fail" for r in rows),
                      unknown=sum(r[key] not in ("pass", "fail") for r in rows),
                      tested=len(rows))
            for key in ("link_check", "posted_date")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id link_check posted_date".split()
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
