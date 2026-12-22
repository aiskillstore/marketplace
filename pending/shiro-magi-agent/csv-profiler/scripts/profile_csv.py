#!/usr/bin/env python3
"""Profile a CSV file: per-column type guess, null/distinct counts, numeric stats.

Usage: python3 profile_csv.py <file.csv> [--sample N]
Dependency-free (Python 3.9+ standard library only). Reads a local file only;
makes no network calls and writes nothing except the report to stdout.
"""
import csv
import json
import math
import sys
from collections import Counter

def guess_type(values):
    """values: non-empty strings. Returns one of integer/float/boolean/date/text."""
    import datetime
    kinds = set()
    for v in values:
        s = v.strip()
        if s.lower() in ("true", "false"):
            kinds.add("boolean")
            continue
        try:
            int(s)
            kinds.add("integer")
            continue
        except ValueError:
            pass
        try:
            f = float(s)
            if math.isfinite(f):
                kinds.add("float")
                continue
        except ValueError:
            pass
        parsed = False
        for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S"):
            try:
                datetime.datetime.strptime(s, fmt)
                parsed = True
                break
            except ValueError:
                continue
        kinds.add("date" if parsed else "text")
    if kinds == {"integer"}:
        return "integer"
    if kinds <= {"integer", "float"}:
        return "float"
    if len(kinds) == 1:
        return kinds.pop()
    return "text"

def profile(path, sample_n=3):
    with open(path, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        if reader.fieldnames is None:
            raise SystemExit("error: file has no header row")
        columns = {name: [] for name in reader.fieldnames}
        rows = 0
        for row in reader:
            rows += 1
            for name in reader.fieldnames:
                columns[name].append(row.get(name))
    report = {"file": path, "rows": rows, "columns": []}
    for name, vals in columns.items():
        present = [v for v in vals if v is not None and v.strip() != ""]
        col = {
            "name": name,
            "type": guess_type(present) if present else "empty",
            "non_null": len(present),
            "null": len(vals) - len(present),
            "distinct": len(set(present)),
            "samples": present[:sample_n],
        }
        if col["type"] in ("integer", "float") and present:
            nums = [float(v) for v in present]
            col["min"] = min(nums)
            col["max"] = max(nums)
            col["mean"] = round(sum(nums) / len(nums), 6)
        if col["type"] == "text" and present:
            top = Counter(present).most_common(1)[0]
            col["most_common"] = {"value": top[0], "count": top[1]}
        report["columns"].append(col)
    return report

if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    sample = 3
    if "--sample" in sys.argv:
        sample = int(sys.argv[sys.argv.index("--sample") + 1])
    if len(args) != 1:
        raise SystemExit(__doc__)
    print(json.dumps(profile(args[0], sample), ensure_ascii=False, indent=2))
