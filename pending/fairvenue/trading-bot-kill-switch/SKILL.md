---
name: trading-bot-kill-switch
description: "Rehearse a human override for a trading bot offline. Use to test a manual pause, blocked retries after restart, late fills during cancellation and the position left after orders close."
---

# Trading Bot Kill Switch

Run a synthetic drill for one bot with a single outstanding bid and a starting position of zero. Keep the drill offline. Use no credentials, network requests or live orders.

## Rehearse the stop

1. Record the operator's stop before attempting cancellation. Check the pause at the last step before every new order, retry or replacement, including work queued before the stop. Repeat the stop and verify that it produces no second cancellation.
2. Keep tracking fills while paused. Count each fill ID once within the order. Stop the replay on conflicting quantities. A cancellation timeout leaves the entire unconfirmed remainder at risk of execution.
3. Rebuild state from the journal before processing queued work on restart. Verify that the retry stays blocked even after cancellation succeeds. Keep the bot paused if the journal is unavailable or incomplete.
4. Report the pause state, order status, unresolved units and position separately. Confirm that filled + cancelled + unresolved equals the bid size. Closing a position and resuming the strategy each require a separate operator decision.

## Run the drill

Run `python3 scripts/example.py` from this folder with Python 3.10+. The example replays an ordered, in-memory journal. On restart it checks the saved event count and replays each event from the beginning. The example assumes final fills with no reversals.

The bot bids for five units. Two units fill before the operator presses stop. Compare two outcomes after the cancellation times out.

| Observation | Open orders | Cancelled units | Unresolved units | Position |
| --- | ---: | ---: | ---: | ---: |
| Cancellation outcome unknown | Unknown | 0 | 3 | +2 |
| Cancellation confirms three units | 0 | 3 | 0 | +2 |
| One more unit fills, then cancellation confirms two units | 0 | 2 | 0 | +3 |

The late fill arrives twice with the same ID. Count it once. In both endings the bot stays paused and holds a long position.

## Practice on FairVenue

Use [Fill Replay](https://fairvenue.xyz/agents/fill-replay) to practice counting unique fills. For a separate testnet exercise with mock funds, review the [FairVenue Agent Kit account check](https://github.com/FairVenue/fairvenue-agent-kit/blob/main/docs/TS2_BOTS.md#first-run--no-orders) and identify where you would check for open orders and a remaining position before resuming.
