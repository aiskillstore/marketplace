# Which junior roles explicitly accept first-time applicants?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, minimum_years, preferred_years`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use 0 only when the employer explicitly accepts no experience. A junior title alone is insufficient. Keep alternatives such as a degree in place of experience in the notes and review them manually.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A accepts beginners despite its preference. B is unclear. C has a one-year minimum.
