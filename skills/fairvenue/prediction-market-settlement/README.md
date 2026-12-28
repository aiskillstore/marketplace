# Prediction Market Settlement for AI agents

Model binary event contract payouts, fees and void outcomes using synthetic data.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/prediction-market-settlement
```

## Ask your agent

> Use `$prediction-market-settlement`. Compare outcomes for a fictional contract with four YES units at 60 cents and two NO units at 35 cents. Each of the two purchases costs one cent in fees. Winning units pay $1. A void pays 50 cents per unit and retains both fees.

## Worked example

The total outlay is $3.12. With free redemption, the net result is +$0.88 for YES, −$1.12 for NO or −$0.12 for a void. A pending result stays open until resolution. The script also checks that a repeated credit with the same reference is counted once.

## Reproduce the calculation

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/prediction-market-settlement.git
cd prediction-market-settlement
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills)
