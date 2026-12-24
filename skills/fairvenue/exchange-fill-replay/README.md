# Exchange Fill Replay

How should a crypto trading bot count a partial fill after a reconnect? Give your order
accounting code six synthetic buy orders. Check whether a replay changes filled units,
resting units, cancelled units, gross cost or volume-weighted average price (VWAP).

[Agent skill](SKILL.md) · [JSON](data/v1.json) · [CSV](data/v1.csv) ·
[Python reference](scripts/example.py) · [Tests](tests/test_example.py)

## Worked example

A bot requests five units. Two fill at $100.00 and two more at $100.10.
Gross cost is (2 × $100.00) + (2 × $100.10) = $400.20. Divide by the four filled units
to get **$100.05 VWAP** before fees. The fifth unit is resting in one case and confirmed cancelled in another.
Replay the same two fill IDs and the gross cost stays $400.20.

| Case | What to check | Filled | Resting | Cancelled | Cost (USD) | VWAP (USD) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| duplicate | A, A, B | 3 | 0 | 0 | 300.60 | 100.20 |
| reordered | B, A, B | 3 | 0 | 0 | 300.60 | 100.20 |
| same-price | Two IDs at one price | 2 | 0 | 0 | 200.00 | 100.00 |
| resting | One unit remains open | 4 | 1 | 0 | 400.20 | 100.05 |
| cancelled | One unit is cancelled | 4 | 0 | 1 | 400.20 | 100.05 |
| unfilled | All five units are cancelled | 0 | 0 | 5 | 0.00 | null |

## Use with an AI agent

```sh
npx skills add FairVenue/exchange-fill-replay
```

> Use `$exchange-fill-replay` to check my local order accounting adapter offline.
> Replay each case twice without resetting between passes. Report the first difference
> and how many cases you checked. If I supply no adapter, label the result as a reference run.

## Run the reference calculation

The Python example uses only the standard library and runs offline after download.
Use Python 3.10 or later. All inputs are synthetic. No accounts, keys or orders are involved.

```sh
git clone https://github.com/FairVenue/exchange-fill-replay.git
cd exchange-fill-replay
python3 scripts/example.py
python3 -m unittest discover -s tests
```

## Check your own adapter

From the repository root, import `check` from `scripts.example` and pass it your adapter
factory. `check` creates one consumer per case and calls it twice with fresh copies of the
same deliveries. The consumer keeps its own state across both passes. Only the scorer reads
the expected outputs.

```python
from scripts.example import Reference, check

def adapter(requested, remainder):
    order = Reference(requested, remainder)
    return order

print(check(adapter))
```

The snippet prints `6` for the reference run. Replace `Reference` with your local order
tracker. Return a callable that accepts the delivery list and produces a dictionary
with integer `filled`, `resting` and `cancelled`, plus `cost` and `vwap` as two-decimal USD
strings for these fixtures. Use `None` for an unfilled VWAP. A mismatch raises an
`AssertionError` naming the case, pass, field and both values.

## Method and data formats

Each case has its own ID scope. Count each finalized fill ID once, even across snapshots.
Two different IDs at the same price both count. Reconcile conflicting quantities or prices
before counting a repeated ID. Use decimal arithmetic for the cost and divide by filled units.
The request must equal filled plus resting plus cancelled units.

The JSON groups deliveries by case. In the CSV, read each `case_id` in `sequence` order.
The five output columns repeat the expected final totals on each row. The unfilled case
has one row with blank delivery fields and blank VWAP.

For FairVenue TS2, the [Agent Kit guide](https://github.com/FairVenue/fairvenue-agent-kit/blob/main/docs/TS2_BOTS.md#fills-and-held-orders)
explains how to scope fill IDs by deployment and account and track finalization.
TS2 runs on Arbitrum Sepolia with mock USDC.

[FairVenue API docs](https://fairvenue.xyz/docs) ·
[FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit) ·
[More trading skills](https://github.com/FairVenue/trading-skills)
