# Observe one active experiment

Start with the actual runner's status API, scheduler ID, last checkpoint and
active owner. Check startup closely. Once the first useful update is verified,
prefer event delivery with tested replay and acknowledgment. Otherwise wait
locally for a bounded interval and keep track of the next decision.

If the job is managed by a scheduler or tracker with a different schema, use
its native read-only interface. Do not infer failure from an empty log, copy
untrusted files into a live run, or scan old attempts for a likely match.

## Optional local reader

[wait_for_decision.py](../scripts/wait_for_decision.py) expects compatible
JSON snapshots on the same Linux host and PID namespace as the workers.
The smallest active layout is a fresh `supervisor.json` in the attempt root.

```json
{"status":"RUNNING","nodes":{"trial-01":{"status":"RUNNING"}}}
```

For a quick check, run from the skill directory with `ATTEMPT` set to the
absolute path of a trusted active attempt. Zero seconds checks once.

```bash
python3 -B scripts/wait_for_decision.py --root "$ATTEMPT" --timeout 0
```

| Exit | JSON result | Meaning |
| --- | --- | --- |
| 0 | A status and usually a source | Inspect the evidence. A hold, failure or milestone can all return 0. |
| 1 | `WAIT_TIMEOUT` | No signal was observed within this window. Job health remains unproven. |
| 2 | `READ_ERROR` | Check arguments, paths, file formats and access directly. |

Treat missing output, malformed JSON or a lost command as an observation gap.
A hold takes precedence over recovery. A completed stage still requires output
verification. Never acknowledge events, release resources or restart work based
on this reader alone.

## Additional layouts

- **Single queue.** `queue/status.json` can declare `WAITING` with a Unix
  `checked` timestamp, or `EXECUTING` with a relative `mode` pointing to the
  active stage. A stage has its own `supervisor.json`. Use `--stage` to pin it.
- **Grouped work.** An `observation.json` such as
  `{"version":1,"production":"work","probes":["trials/3"]}` binds disjoint
  stage directories. The default `monitor/current.json` is optional. If its
  presence is required, pass `--monitor monitor/current.json` explicitly.
  A missing file then raises `MISSING_MONITOR` on an otherwise quiet check.
  Check every registered probe, its `incremental-outcome.json` and completion records even
  after `PRODUCTION_DONE`. If present, `dispatch.json` must bind the exact
  observation file by `observation_sha256`.
- **Controller handoff.** Set `--monitor paired/current.json` to select an
  alternate live controller. Keep root holds active. Add `--require-locks`
  only when the controller and guardian hold lifetime locks.
- **Event stores.** Compatible rollback-journal SQLite databases use
  `events.sqlite` at a queue root or in `gpu-admission/` or `gpu-queue-guard/`.
  The reader needs SQLite JSON functions. See the [schema fixture](../scripts/test_capacity_signal.py).
  WAL databases require another read-only adapter.
- **Optional integrations.** See [watchdog](watchdog.md) for coordinator
  health and [observer windows](observer.md) for a bounded relay. Neither
  integration is needed for a one-time local check.

The reader polls every 15 seconds by default. Active supervisor files must be
refreshed within 180 seconds. Check whether the producer actually supplies
that heartbeat. Long epochs can legitimately have no new metric. Investigate
a stale signal against the live process and the producer's expected cadence.

Before relying on any layout, rehearse a hold, owner loss, a stale update
and an actionable event in a separate fixture. Verify the scope still covers
the active controller and all queues after a handoff.
