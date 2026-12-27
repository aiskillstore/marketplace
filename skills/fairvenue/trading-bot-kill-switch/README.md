# Trading Bot Kill Switch for AI agents

Test a trading bot shutdown with partial fills, late executions and a restart.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/trading-bot-kill-switch
```

## Ask your agent

> Use `$trading-bot-kill-switch`. Stop a bot after two units of a five-unit bid fill. Simulate a late fill during cancellation. Show what happens to the position and to a queued retry after restart.

## Worked example

After two units fill, the operator pauses the bot. Until cancellation is confirmed, three units may still execute. If all three cancel, the position stays at +2. If another unit fills before cancellation and its message arrives twice, the bot counts it once and finishes at +3.

Both cases end with zero open orders. The replay restores the pause from a synthetic in-memory journal and blocks a queued retry. It never closes positions or submits orders.

## Run offline

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/trading-bot-kill-switch.git
cd trading-bot-kill-switch
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit) · [FairVenue](https://fairvenue.xyz/)
