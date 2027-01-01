# How many ads and distinct cities does each employer have?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, employer, cities`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use comma-separated city keys without spaces after commas. Include region and country in ambiguous names. Keep the same employer grouping across the collection window. An unknown employer bucket can contain unrelated companies.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). North has two ads across two cities. South has one ad with no confirmed city. A city count cannot establish headcount.
