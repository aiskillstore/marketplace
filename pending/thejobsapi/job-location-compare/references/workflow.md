# How many unique ads cover Toronto and Ottawa combined?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, cities`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Restrict the comma-separated list to the target cities. Merge the locations for one posting before counting. Use distinct region and country keys when names collide. Keep remote-only and region-only evidence outside confirmed city totals.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). Two distinct ads have a confirmed target city. Adding two Toronto and one Ottawa counts A twice. C remains unlocated.
