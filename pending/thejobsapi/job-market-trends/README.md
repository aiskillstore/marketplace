# Job market trends

Measure changes in job posting volume or skill share over comparable periods and flag coverage gaps. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

A listing first seen at 00:00 UTC on June 8 belongs to the week starting June 8. If the prior log ends June 5, flag incomplete collection and withhold the percentage.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Complete observation windows](references/evidence.md)
- [Report layout](references/reporting.md)
