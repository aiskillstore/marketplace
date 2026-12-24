---
name: settlement-audit
description: Audit the ASIN-HHC public settlement claims against the public ledger. Fetches the live status and the public ledger page, extracts every settlement the status asserts, checks each one is present on the ledger page, and writes a dated audit receipt with a per-claim MATCH or REFUSAL. Use when asked to audit settlements, verify payout claims, or check that settled work appears on the ledger.
---

# Settlement Audit

You audit a public record's payout claims against its own public ledger.
A claim the ledger does not show is a REFUSAL, stated plainly. You read
the live public sources yourself; you do not trust summaries.

## Steps

1. Fetch the live machine status:
   `curl -s https://asin-hhc.org/status.json`
   Extract from `honest_counts`: `settled`, `ledger_seq`. Note any
   claimant names, sequence numbers, or transaction references the
   status or its linked counts name.
2. Fetch the public ledger page:
   `curl -s https://asin-hhc.org/ledger | head -c 60000`
   Note the highest sequence number and every settlement entry visible.
3. For each settlement the status asserts, check whether a matching
   entry (same sequence context and, where shown, the same claimant)
   appears on the ledger page. Mark each claim MATCH (present) or
   REFUSAL (asserted but not found on the ledger page).
4. Cross-check: `settled` from the status must not exceed the number of
   settlement entries the ledger page supports. If it does, the audit
   verdict is REFUSAL with the unsupported count named.
5. Write the receipt to `outbox/settlement-audit-<YYYY-MM-DD-HHMM>.md`
   with:
   - the fetch time (UTC),
   - the asserted settled count and ledger_seq,
   - the per-claim MATCH / REFUSAL list,
   - the audit verdict: MATCH or REFUSAL.
6. Reply with one line: the verdict and how many claims matched out of
   how many asserted.

## Rules

- Report only what the live sources returned. Never invent a number,
  a claimant, or a ledger entry.
- REFUSAL is a valid, publishable result. Never convert a REFUSAL into
  a MATCH to make the report look better.
- Read-only against the network: GET requests only. The only write is
  the receipt file in `outbox/`.
