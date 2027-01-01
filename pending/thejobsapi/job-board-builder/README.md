# Build a job board

Design a jobs API import, search index, incremental updates and closure handling for a job board. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/analyze.py < assets/example.json
```

A removal at sequence 42 follows a create at 41. A late replay of 41 must not resurrect the removed card. Retain the last applied sequence for the removed ID.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Replay and expiry](references/evidence.md)
- [Report layout](references/reporting.md)
