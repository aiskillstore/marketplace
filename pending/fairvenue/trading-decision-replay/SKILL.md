---
name: trading-decision-replay
description: "Reconstruct what an agent knew when it made an order decision. Use to audit late cancellations, ambiguous acknowledgements, partial fills and look-ahead bias in a trading bot replay."
---

# Trading Decision Replay

Explain a past decision without hindsight. Use a sanitized trace from a single deployment, account and order. Keep the decision log immutable.

1. Save a snapshot ID, its source time, when the agent read it, order status and the fill IDs included. Record an explicit decision cutoff on the same clock. Resolve timestamp ties with a local ingestion sequence if needed.
2. Select only snapshots read by the cutoff. Within that set choose the latest authoritative source state. Bind the report to its specific snapshot. Never include a later fill lookup unless its result was available by the cutoff.
3. Check that the selected snapshot includes the full matched fill set. Deduplicate identical fills. Stop on conflicting IDs, invalid sizes or unknown scope. An uncertain order may still execute. Hold the full unresolved quantity until terminal confirmation.
4. Replay later evidence at its own cutoff and compare the two reports. Preserve the original finding. Any released amount describes the old order's capacity only. Account for other reservations and risk limits separately.

## Reproduce the decision

Run `python3 scripts/example.py` here. The synthetic order is for five units. Snapshot S1 records fills A and B for four units total. At 120 ms the last unit is unresolved. A cancellation timestamped 110 ms only reaches the agent at 150 ms. At 120 ms the released amount is zero. At 150 ms the confirmed cancellation releases one unit.

Report both cutoffs, snapshot IDs, source and read times, unique fill IDs, filled, held and released units. The example uses complete cumulative snapshots, strictly increasing source versions and an inclusive read cutoff.

## Apply it to FairVenue

Take a saved [FairVenue testnet](https://fairvenue.xyz/agents) account trace and replay its reads locally. Use [Fill Replay](https://fairvenue.xyz/agents/fill-replay) to check the underlying fill accounting before reviewing the decision. Keep private identifiers out of reports and use the offline example without credentials or order submission.
