# New job alerts

Build a saved search that reports newly seen openings without repeating old links or treating a sample rotation as a closure. Use only with supplied job data or an explicit request for The Jobs API.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/diff.py assets/previous.json assets/current.json
```

A delivery fails after the first of three messages. On restart, consult the delivery record and retry only the remaining two after checking the original request.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Restarts and delivery records](references/evidence.md)
- [Report layout](references/reporting.md)
