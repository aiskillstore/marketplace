"""How did distinct new ads change across two consecutive complete weeks? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys
from collections import Counter
from datetime import date, timedelta


def checked_coverage(data):
    if not isinstance(data, dict) or set(data) != {"coverage", "rows"}:
        raise ValueError("Include coverage for both weeks and a rows array")
    coverage = data["coverage"]
    if not isinstance(coverage, dict) or set(coverage) != {"previous", "current"}:
        raise ValueError("Both weeks require a coverage record")
    starts = []
    for key in ("previous", "current"):
        week = coverage[key]
        if not isinstance(week, dict) or week.get("complete") is not True:
            raise ValueError("Confirm both full weeks before comparing")
        total = week.get("distinct")
        if type(total) is not int or total < 0:
            raise ValueError("Supply a verified distinct count for each week")
        starts.append(date.fromisoformat(week.get("start_utc", "")))
    if starts[1] - starts[0] != timedelta(days=7):
        raise ValueError("Week start dates must be seven days apart")
    return coverage


def analyze(rows, coverage):
    counts = Counter(r["cohort"] for r in rows)
    if set(counts) - {"previous", "current"}:
        raise ValueError("Resolve missing or invalid cohorts first")
    if any(counts[k] != week["distinct"] for k, week in coverage.items()):
        raise ValueError("Rows do not reconcile with the weekly totals")
    old, new = counts["previous"], counts["current"]
    return dict(previous=old, current=new, change=new-old,
                percent=round((new-old)*100/old, 2) if old else None)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    data = json.load(sys.stdin)
    coverage = checked_coverage(data)
    records = data["rows"]
    if not isinstance(records, list):
        raise ValueError("Provide a rows array")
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
    print(json.dumps(analyze(rows, coverage), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError) as error:
        sys.exit(str(error))
