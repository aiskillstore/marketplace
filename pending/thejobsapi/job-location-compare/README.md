# Compare jobs across cities

Compare the same occupation across cities or countries while preserving location precision, currencies and local title variants. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

A listing names both Portland, Maine and Portland, Oregon. Keep two city keys and one overall ID. A US-wide remote role with no worksite adds no verified Portland location.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Comparable geography](references/evidence.md)
- [Report layout](references/reporting.md)
