# Which required criteria still lack evidence?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, priority, evidence`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use requirement IDs for a single posting. Label direct only when a supplied résumé line supports the exact criterion. Keep the evidence quotation in private notes. Use adjacent for related experience. Never put a résumé in a search query.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A has direct support. Ask for a concrete example for B before drafting. C is optional and unknown.
