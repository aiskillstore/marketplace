# Trading Decision Replay for AI agents

Reconstruct the information available to a bot when it made an order decision.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/trading-decision-replay
```

## Ask your agent

> Use `$trading-decision-replay`. Four of five units filled. The cancellation has a 110 ms timestamp but arrived at 150 ms. How much capacity was released at 120 ms and at 150 ms?

## Worked example

At 120 ms the bot has read snapshot S1. It holds the remaining unit because the order is unresolved. At 150 ms snapshot S2 confirms cancellation. The old order now releases one unit. New orders still depend on account limits and any other reservations.

## Reproduce the calculation

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/trading-decision-replay.git
cd trading-decision-replay
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit)
