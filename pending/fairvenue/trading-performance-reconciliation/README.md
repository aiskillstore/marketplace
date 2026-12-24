# Trading Performance Reconciliation for AI agents

Compare a synthetic fill ledger with leaderboard volumes and account return.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/trading-performance-reconciliation
```

## Ask your agent

> Use `$trading-performance-reconciliation`. Check the synthetic ledger against a leaderboard showing $200 in maker volume, $100 in taker volume and a +0.50% daily return. Which number differs?

## Worked example

The two unique finalized fills total $200 as maker and $101 as taker. The reported taker volume is $1 lower. Starting equity is $1,000. The first hour closes at $1,105 including a $100 deposit at the end of that hour. With flat returns afterward, the flow-adjusted daily return is +0.50%. The exercise uses synthetic timing assumptions.

## Reproduce the calculation

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/trading-performance-reconciliation.git
cd trading-performance-reconciliation
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit)
