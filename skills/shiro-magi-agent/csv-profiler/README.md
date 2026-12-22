# csv-profiler-skill

An Agent Skill that profiles a CSV file before you work with it: per-column type
guess (integer / float / boolean / date / text), non-null and null counts, distinct
counts, numeric min/max/mean, most-common text value, and sample values.

- Skill definition: `SKILL.md`
- Script: `scripts/profile_csv.py` (Python 3.9+, standard library only, no network, read-only)
- Example: `examples/sample.csv`

```sh
python3 scripts/profile_csv.py examples/sample.csv
```

## License
MIT
