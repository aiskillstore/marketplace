# Which cards have the basic fields needed for a preview?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, title, employer, url`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use plain text values. This local preflight checks shape only. It never opens links. Verify the employer destination and current status, escape fields when rendering, and check publication permissions before publishing.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). A passes the basic checks. B needs an employer. C has an unsafe URL scheme. Neither B nor C should render as a live card.
