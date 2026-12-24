# Market Data Quality for AI agents

Check order book sequence gaps, stale quotes and empty sides.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/market-data-quality
```

## Ask your agent

> Use `$market-data-quality`. A snapshot arrived at 41. The next two deltas were 43 and 42, followed by a fresh snapshot at 44. If deltas must be consecutive, when can I use the book again?

## Worked example

In this synthetic feed, delta 43 reveals a gap. The late packet at 42 leaves the book in recovery. A complete snapshot at 44 restores a usable two-sided quote. The [four replay cases](scripts/cases.json) also cover stale quotes, omitted sides, empty sides and crossed prices.

## Reproduce the calculation

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/market-data-quality.git
cd market-data-quality
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit)
