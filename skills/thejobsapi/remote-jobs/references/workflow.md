# Can a UK resident work without office visits?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, residence_allowed, visits`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use yes or no only for explicit residence terms. Map mandatory visits to weekly, monthly or required. Use none only for an explicit no-visit policy. Payroll, visa status and time-zone overlap still need their own evidence.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A meets the stated constraints. B requires visits. Ask C whether UK residents can join payroll.
