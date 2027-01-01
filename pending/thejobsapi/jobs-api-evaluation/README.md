# Evaluate a jobs API

Compare jobs APIs using matched samples, link checks and disclosure rates. Use when testing providers against a user’s coverage and budget requirements.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

Of 20 sampled links, 16 lead to the advertised job, two lead to unrelated pages and two cannot be checked. Report 16 confirmed out of 20 sampled and 16 out of 18 checked. Label both denominators.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Benchmark design](references/evidence.md)
- [Report layout](references/reporting.md)
