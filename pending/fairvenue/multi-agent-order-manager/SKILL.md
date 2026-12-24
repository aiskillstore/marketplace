---
name: multi-agent-order-manager
description: "Test a shared order size limit across multiple agents. Use for concurrent reservations, idempotent retries, partial fills, ambiguous timeouts and release after a confirmed cancellation."
---

# Multi-Agent Order Manager

Test whether two agents can consume the same capacity. Use a single budget for one account, instrument, side and time window. Work in integer units.

1. Give each intent a unique request ID. Store the agent, size and result with it. An exact retry returns the prior record with zero new grant. A changed payload under the same ID requires review.
2. Serialize the capacity check and reservation. Count both filled units and outstanding reservations. Keep every unit covered while an acknowledgement is uncertain.
3. Reconcile against authoritative cumulative fills. A partial fill moves units from reserved to filled. Release residual units only with a confirmed terminal record that includes the final cumulative quantity.
4. Verify `filled + reserved + free == limit` and nonnegative balances after every transition. Store denials too. Retrying a denied intent must never turn it into a new grant.

## Exercise the race

Run `python3 scripts/example.py` from this folder. The synthetic budget is five units. After three fills and one outstanding unit, two agents request the last free unit concurrently. Exactly one succeeds. Its retry and timeout consume zero additional units. A final cancellation with zero fills restores one unit.

Return the grants, cumulative fills, reservations and free capacity before and after the cancellation. Report the invariant and any conflicting observations. The winning agent can vary.

This offline example shares one lock in a single process. For independent processes, use durable transaction isolation, a unique intent key and atomic budget updates. On restart, reconcile existing requests before granting new capacity. Treat a local grant as bookkeeping only.

## Practice with FairVenue

Use sanitized [FairVenue testnet](https://fairvenue.xyz/agents) account exports to test two strategies sharing a small mock balance. Replay partial fills using the [Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit). Compare the combined reservations against the shared budget. Keep keys, live orders and network calls outside this exercise.
