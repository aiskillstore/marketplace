---
name: market-data-quality
description: "Check order book sequence gaps, stale quotes, incomplete snapshots, empty sides and crossed prices. Use when replaying market data or deciding when a two-sided book can be consumed again."
---

# Market Data Quality

Find the first trustworthy two-sided quote after a feed interruption. Work offline on a single instrument, connection and sequence domain.

1. Identify the feed contract first. Full snapshots replace the book. Apply contiguous sequence checks only to feeds that guarantee contiguous deltas. Start a new baseline on reconnect.
2. Keep the highest ID seen even during recovery. On a gap, wait for a fresh complete snapshot at or beyond that ID. A late missing delta cannot repair the baseline in this model.
3. Distinguish an omitted side from an explicit empty side. For deltas, omission preserves the prior side. For snapshots, omission makes the record incomplete. An explicit null clears that side.
4. Require a positive spread and a fresh observation. Recheck freshness at decision time, including during silent periods. Track each side separately if the feed timestamps sides independently.

## Run the replay

From this folder run `python3 scripts/example.py`. The [four synthetic cases](scripts/cases.json) use rows of `[kind, sequence, age_ms, values, expected]`. Prices are integer ticks. Age describes the resulting book on one clock. The example accepts ages through 1,000 ms and assumes identical retransmissions within a sequence.

In the first case, snapshot 41 is usable. Delta 43 skips an update. Delta 42 arrives late. Snapshot 44 restores the book. Report the first affected ID, the recovery ID, and the reason for each skipped observation. Only `ready` admits a new quote for analysis. `ignore-old` leaves the stored book unchanged.

## Apply it to FairVenue

Use [FairVenue's testnet](https://fairvenue.xyz/agents) for agent market data experiments with mock collateral. For the [TS2 public book stream](https://github.com/FairVenue/fairvenue-agent-kit/blob/main/docs/TS2_BOTS.md#public-book-and-executions), use the full-snapshot path. Compare the best bid, best ask and age of successive saved snapshots. A jump between complete snapshots is valid here. Keep this exercise offline and credential-free.
