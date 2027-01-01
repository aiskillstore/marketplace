# How many sampled URLs and posting dates were usable?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, link_check, posted_date`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Score each provider separately with identical query budgets. Enter pass for a verified destination and a publication date confirmed on the source respectively. Use fail only for verified problems. Keep blocked checks unknown. Confirm required coverage and licensing separately.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). Two links passed. Of three dates, one was confirmed, one contradicted and one unknown. Do not report unknown as a failed date.
