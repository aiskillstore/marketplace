# Shared GPU rollout

**GPU work requires explicit human authorization.** Verify that the grant
covers this run, the chosen devices, the intended operation and the remaining
budget. Check it before the first GPU measurement and before expanding or
resuming work. Plan approval or a `TRIAL` recommendation alone grants no access.

Use the project's trusted scheduler, resource reservations and stop controls.
The [concurrency helper](../scripts/next_concurrency.py) only evaluates a
supplied snapshot. It has no device access and cannot validate the inputs.

## Choose the next placement

1. Before the first wait, identify every permitted device and the active
   limits for memory, workers, host resources, time and cost. Recheck the
   entire pool periodically, including devices that were previously busy.
   Respect other users and reservation ownership.
2. For an unmeasured workload, use a bounded authorized canary. Record device
   class, shapes, precision, peak process and allocator memory, simultaneous
   load, output checks and required headroom. Keep held-out data closed.
3. Spread ready independent work across eligible devices, then fill the
   highest verified safe concurrency per card. Preserve simultaneous start
   and atomic reservation requirements for distributed jobs.
4. If authorized and useful work remains, test consecutive levels. With
   N comparable workers actually computing on one card, trial one extra
   worker. Otherwise use an approved full-group trial. Account for all
   probe work in the budget and monitor it alongside the main queue.
5. Verify overlap, numerical agreement, peak memory, external pressure,
   progress and deadlines before recording PASS. Speed is diagnostic in
   this policy. Enforce hard limits even when throughput improves. Isolate
   unsafe profiles, keep healthy placements moving and require new evidence
   before re-entry.

Recheck ownership and reserve capacity atomically at launch. A snapshot can
be stale by the time a worker starts. Preserve existing jobs and their
registered configuration when revising a future placement.

## Try a single decision

Run from the skill directory. Two comparable workers are active. A third
is queued, one slot is free, and 60 seconds remain for one 30-second trial.

```bash
python3 -B scripts/next_concurrency.py <<'JSON'
{
  "levels": [{"level": 1, "status": "PASS"}, {"level": 2, "status": "PASS"}],
  "authorized": 3, "supported": 3, "incremental_peers": 2,
  "free_slots": 1, "queued": 1, "trial_jobs_left": 1,
  "seconds_left": 60, "trial_s": 30
}
JSON
```

Expect `action=TRIAL`, `reason=add_one_probe`, `candidate=3` and
`preferred_measured=2`. Changing `free_slots` to 0 yields `HOLD`.

Use per-card counts. For a baseline with no verified levels, the count of
comparable live peers must be zero. With `incremental_peers`, the additional counts
`free_slots` and `queued` exclude the live peers. Alternatively pass totals
`live_capacity` and `ready` including the peers. Never mix both representations.
Omit `incremental_peers` for full-group trials. Budget one worker-run for
an increment or the entire next group for a full trial.

| Action | Next step |
| --- | --- |
| TRIAL | Check authority, live reservations and the stop mechanism before a probe. |
| HOLD | Wait for useful demand, compatible peers or safe capacity. |
| STOP | End expansion at the stated limit. Keep unrelated healthy work moving. |
| REVIEW | Check whether the launcher can support the requested level. |
| RECHECK | Resolve the outstanding observation before another attempt. |

An unresolved outcome always needs reconciliation, even if another limit
currently prevents expansion. Keep the original execution record.
