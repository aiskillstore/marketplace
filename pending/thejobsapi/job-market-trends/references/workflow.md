# How did distinct new ads change across two consecutive complete weeks?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, cohort`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Assign each ID once by first collection time. Confirm both windows cover seven complete UTC days with identical filters before running. Stop if a page is missing. If the baseline has zero ads, report absolute change only.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). The count rose from one to two, an increase of one. A percentage on this small base is unstable.
