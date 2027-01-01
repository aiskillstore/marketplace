# Can I finish a weekday shift by 18:00 local time?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, start, end`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use one shift per row with a unique shift ID. Enter local 24-hour HH:MM values without offsets. Split overnight shifts and check both days. Confirm commute time and rotating weekends separately.

Override the example defaults with the options `--finish 18:00` before the input redirect.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A finishes in time. B runs late. C needs a confirmed finish. Ask whether closing duties extend beyond the published shift.
