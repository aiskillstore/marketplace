# Advertised salary research

Compare employer pay ranges by role, currency and pay period. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/pay.py < assets/example.json
```

USD 25 per hour and CAD 25 per hour belong in different groups. A USD 52,000 annual salary belongs in another group even if dividing it by assumed hours would yield 25.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Comparable pay units](references/evidence.md)
- [Report layout](references/reporting.md)
