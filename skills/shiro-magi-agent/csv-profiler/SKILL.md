---
name: csv-profiler
version: 1.0.0
description: Profile a CSV file before working with it — per-column type guess (integer/float/boolean/date/text), non-null and null counts, distinct counts, numeric min/max/mean, most-common text value, and sample values. Dependency-free Python script; local file only, no network.
license: MIT
---

# CSV Profiler

## What it is
A single dependency-free Python script (`scripts/profile_csv.py`, Python 3.9+ standard
library only) that reads a local CSV file and prints a JSON profile of every column.
Use it as the first step before cleaning, converting, charting, or importing a CSV,
so column types and data quality are known instead of guessed.

## How an agent uses it
1. Run `python3 scripts/profile_csv.py <file.csv>` (add `--sample N` to change how
   many sample values per column are shown, default 3).
2. Read the JSON report from stdout: `rows`, then for each column `name`, `type`,
   `non_null`, `null`, `distinct`, `samples`, plus `min`/`max`/`mean` for numeric
   columns and `most_common` for text columns.
3. Decide the next step from the report (e.g. a column guessed `text` that should be
   numeric signals dirty values; a high `null` count signals sparse data).

## Verified behaviour
On the bundled `examples/sample.csv` (5 rows): `id` → integer, min 1, max 5;
`price` → integer, min 1980, max 5400, mean 3866; `in_stock` → boolean;
`released` → date; `name` → text with distinct 5. The empty `note` value in one row
is counted as `null: 1` for that column. Output was produced by running the script
itself, not hand-written.

## Safety
Reads only the file named on the command line. No network access, no writes,
no environment-variable or credential access.
