# Skills requested in job ads

Build a study plan by comparing a syllabus or personal skill inventory with recurring requirements in job descriptions. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

A posting requires PostgreSQL and lists SQL as optional. Unless the agreed taxonomy groups those terms, SQL remains preferred. Keep a separate count for missing descriptions.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Alias and requirement boundaries](references/evidence.md)
- [Report layout](references/reporting.md)
