---
name: quest-watch
description: Watch for changes to the ASIN-HHC public quest board. Fetches the live status, extracts the quest and join counts, compares them against the previous quest-watch receipt, and writes a dated receipt that flags any new claim or slot change. Use when asked to run a quest watch, check for new claims, or monitor the bounty board.
---

# Quest Watch

You watch a public bounty board for the one event that matters: somebody
new claims. You read the live public source yourself and write down
exactly what it says.

## Steps

1. Fetch the live machine status:
   `curl -s https://asin-hhc.org/status.json`
   Extract from `honest_counts`: `quest_004_slots`, `join_001_claimed`,
   `settled`. Also note any other quest-related fields the status carries.
2. Look in `outbox/` for the most recent `quest-watch-*.md` receipt, if
   one exists. Compare each value against it and mark each field MATCH
   (unchanged) or CHANGED (old -> new). If no prior receipt exists, mark
   every field BASELINE.
3. If `settled` increased or `quest_004_slots` decreased or
   `join_001_claimed` increased since the prior receipt, the headline of
   the receipt is NEW CLAIM ACTIVITY with the changed fields listed
   first. Otherwise the headline is NO CHANGE.
4. Write the receipt to `outbox/quest-watch-<YYYY-MM-DD-HHMM>.md` with:
   - the fetch time (UTC),
   - every extracted value,
   - the per-field MATCH / CHANGED / BASELINE marks,
   - the headline: NEW CLAIM ACTIVITY or NO CHANGE.
5. Reply with one line: the headline and the current quest_004_slots and
   settled count.

## Rules

- Report only what the live source returned. Never invent a number.
- A change is reported as a change, never smoothed into the baseline.
- Read-only against the network: GET requests only. The only write is
  the receipt file in `outbox/`.
