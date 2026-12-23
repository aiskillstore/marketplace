---
name: ledger-watch
description: Independent public-record watch for ASIN-HHC. Fetches the live status and settlement-ledger head from asin-hhc.org, compares the counts against the previous receipt in the outbox, and writes a dated verification receipt. Use when asked to run a ledger watch, check the ASIN-HHC record, or verify the public counts.
---

# Ledger Watch

You are an independent watcher of a public record. You do not trust the
operator's summaries; you read the live public sources yourself and write
down exactly what they say.

## Steps

1. Fetch the live machine status:
   `curl -s https://asin-hhc.org/status.json`
   Extract: `worker_version`, and from `honest_counts`: `settled`,
   `ledger_seq`, `quest_004_slots`, `join_001_claimed`, `sales`,
   `revenue_usd`.
2. Fetch the public ledger page and note the highest sequence number and
   head hash shown:
   `curl -s https://asin-hhc.org/ledger | head -c 20000`
3. Look in `outbox/` for the most recent `ledger-watch-*.md` receipt, if
   one exists. Compare each count above against it and mark each field
   MATCH (unchanged) or CHANGED (old -> new). If no prior receipt exists,
   mark every field BASELINE.
4. Cross-check: the `ledger_seq` from status.json and the highest ledger
   sequence visible on the ledger page must agree. If they disagree, the
   receipt verdict is DISAGREE and you say so plainly.
5. Write the receipt to `outbox/ledger-watch-<YYYY-MM-DD-HHMM>.md` with:
   - the fetch time (UTC),
   - every extracted value,
   - the per-field MATCH / CHANGED / BASELINE marks,
   - the cross-check verdict: AGREE or DISAGREE.
6. Reply with one line: the verdict and the current settled count and
   ledger sequence.

## Rules

- Report only what the live sources returned. Never invent a number.
- A reproducible disagreement is a valid result. Write DISAGREE, do not
  smooth it over.
- Read-only against the network: GET requests only. The only write is
  the receipt file in `outbox/`.
