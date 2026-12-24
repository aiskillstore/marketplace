---
name: trading-performance-reconciliation
description: "Reconcile a trading leaderboard with finalized maker and taker fills and daily account return. Use to compare an executed-volume export, settlement status, equity snapshots and external cash flows."
---

# Trading Performance Reconciliation

Rebuild a leaderboard row for a single anonymized account and deployment. Use a single UTC day, one quote currency and a shared reporting cutoff.

1. Select the execution window `[00:00 UTC, next 00:00 UTC)`. Take each fill's authoritative state at the reporting cutoff. Match on scoped fill ID. Collapse identical duplicates, reconcile conflicting versions and keep unsettled records separate.
2. Sum executed price times absolute filled units separately for maker and taker. Use the liquidity flag for each fill. Keep fees outside gross volume. Compare your two totals to the reported columns separately.
3. Match the return calculation to the published methodology. Use account equity including fees and open positions at every boundary. Deduct external flows once. Compound the interval growth factors before rounding.
4. Report signed differences as reconstructed minus displayed. Include units, time boundaries, distinct fill counts, pending IDs and the valuation convention. Compare figures at the leaderboard's display precision. Keep eligibility and ranking as separate questions.

## Reproduce the numbers

Run `python3 scripts/example.py` here. The synthetic fixture uses integer cents and whole units. Each fill has a single status at cutoff. The daily series has 25 hourly boundaries and 24 external flows, each modeled at the end of its hour. Positive flow means a deposit.

Equity starts at $1,000. The first hour ends at $1,105 after a $100 deposit. The growth factor is `(1105 − 100) / 1000`. Flat subsequent hours leave the daily return at +0.50%. The ledger shows $200 maker and $101 taker. A displayed taker figure of $100 has a +$1 difference. Return differences are in percentage points.

## Check a FairVenue export

The [December 22 FairVenue rules](https://fairvenue.xyz/hackathon/rules) specify finalized volume by role and a compounded, flow-adjusted daily return. For an exact event replay, match the organizer's timing conventions. Use the synthetic calculation to check arithmetic first.

[FairVenue](https://fairvenue.xyz/) offers an AI-first testnet with mock USDC. Its proposed fee model uses the same fee options across volume levels. To evaluate fees on a small account, compare gross fills with changes in net equity. Use saved data only, with no credentials or trading.
