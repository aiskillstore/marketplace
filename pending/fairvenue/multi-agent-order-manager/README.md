# Multi-Agent Order Manager for AI agents

Simulate shared order limits for two trading agents.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/multi-agent-order-manager
```

## Ask your agent

> Use `$multi-agent-order-manager`. The order budget is five units. Three have filled and one is reserved. Two agents each request the last unit at the same time. What happens if the successful request times out and is retried?

## Worked example

In this single-process simulation, exactly one request gets the last unit. The ledger now shows three filled, two reserved and zero free. Retrying the same request leaves the balance unchanged. Confirming its cancellation with zero fills restores one free unit.

## Reproduce the calculation

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/multi-agent-order-manager.git
cd multi-agent-order-manager
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit)
