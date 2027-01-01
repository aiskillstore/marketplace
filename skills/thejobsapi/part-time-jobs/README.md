# Part-time and shift work

Find part-time, per diem and temporary shifts that fit specific days, hours and availability. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

A Friday 22:00 to Saturday 02:00 shift overlaps Saturday. Someone free only on Friday has a two-hour conflict even when the roster labels the shift Friday.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Weekly availability](references/evidence.md)
- [Report layout](references/reporting.md)
