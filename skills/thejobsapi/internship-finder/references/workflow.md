# Which placements accept a student who is currently enrolled and can start in June?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, start_month, enrollment`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use a single intake year and fixed starts only. Record months as 1 through 12. Flexible starts need confirmation. Check application deadlines, degree stage and work authorization independently before recommending a placement.

Override the example defaults with the options `--month 6` before the input redirect.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A starts in June and requires enrollment. B starts in July. Ask C for the intake dates.
