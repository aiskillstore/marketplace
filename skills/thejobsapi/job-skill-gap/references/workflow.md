# How often is SQL required rather than preferred?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, required, preferred`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use exact comma-separated canonical skill names. Enter a dash for an explicitly empty list. Keep unknown sections as ?. Do not collapse NoSQL into SQL. Use a separate employer breakdown to check concentration.

Override the example defaults with the options `--skill SQL` before the input redirect.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). One ad requires SQL and another prefers it. C lacks preference evidence. A useful exercise is a grouped query that preserves categories with zero matches.
