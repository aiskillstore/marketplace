# How did distinct new ads change across two consecutive complete weeks?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Supply a JSON object with `coverage` and `rows`. For each of `previous` and `current`, record the first UTC date as `start_utc`, whether the entire seven-day interval was observed as `complete`, and the verified distinct posting total as `distinct`. Use the collection log for these values. Do not infer coverage from a file of ad rows.

Each row needs a unique `id` and a `cohort` of `previous` or `current`. A week with zero rows needs a verified total of zero and complete coverage. An empty array is valid only when both weeks meet that condition. Keep original URLs and quotations alongside the report.

Assign each ID once by first collection time. Confirm both windows cover seven complete UTC days with identical filters before running. Stop if a page is missing. If the baseline has zero ads, report absolute change only.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). The count rose from one to two, an increase of one. A percentage on this small base is unstable.
