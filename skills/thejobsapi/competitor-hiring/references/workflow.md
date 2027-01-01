# How much of each retailer’s advertising is for engineering?

Fictional example for practice.

Use the [input template](../assets/example.json) to encode the reviewed facts locally. These labels are derived from the evidence, separate from the API response. Use a JSON array with the fields `id, employer, family`. Supply nonempty strings. Use a unique id and mark missing evidence with `?`. Keep original URLs and quotations alongside the report.

Use one verified employer and primary family per ad. Keep unclassified ads in the denominator. Check aliases before grouping. The same engineering count can represent very different shares.

## Check the calculation

Run from the skill folder with Python 3.10 or newer. The helper reads standard input and writes JSON. It makes no requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Compare with [the expected output](../assets/expected.json). North has one engineering ad out of two. South has one out of one. The smaller sample cannot establish a strategy.
