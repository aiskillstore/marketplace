# Which six-month contracts guarantee at least 30 hours a week?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, term_months, guaranteed_hours`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

This screen uses exactly six months and a 30-hour floor. Enter only guaranteed hours. A possible extension or “up to 40” leaves the guarantee unknown. Keep the pay unit and employment status in the accompanying notes.

Override the example defaults with the options `--months 6 --hours 30` before the input redirect.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A meets both conditions. Ask B for the minimum written into the contract. C ends too soon.
