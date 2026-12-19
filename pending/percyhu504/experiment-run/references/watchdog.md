# Optional coordinator watchdog

A coordinator can disappear while its workers keep running. Use an existing
trusted watchdog when available. This skill ships a [read-only bridge](../scripts/watch_signal.py).
The project supplies the service, its private state and any notification
channel. Without that service, omit both watchdog arguments and report the
coverage gap. Continue [bounded observation](monitoring.md) while connected.

## Reader interface

The bridge imports `scripts.coordinator_watchdog` from the trusted host
project. Use only a verified checkout for this import. A module loaded from
an untrusted run directory could execute arbitrary code. The interface is
illustrated by a [synthetic test](../scripts/test_watch_signal.py).

| Member | Required meaning |
| --- | --- |
| `binding(state_dir)` | A mapping with a stable `instance`, absolute attempt `root` and absolute controller file `source`. |
| `snapshot(state_dir)` | A mapping with matching `instance`, integer `epoch`, boolean `fresh`, Unix timestamp `due` and list `alerts`. |
| `GRACE` | Review time in seconds reserved before the primary deadline. |

Each open alert supplies `reason` and `event_id`. The default controller
source is `monitor/current.json` under the attempt. For another controller
pass the same relative `--monitor` path used by the service. Bind one active
controller and use a private state directory outside the attempt.

Set `SKILL`, `ATTEMPT` and `STATE` to their absolute directories and `EPOCH`
to the current watchdog generation. From the trusted host project root,
check one snapshot.

```bash
PYTHONPATH=. python3 -B "$SKILL/scripts/wait_for_decision.py" \
  --root "$ATTEMPT" --watchdog-state "$STATE" --epoch "$EPOCH" --timeout 0
```

## Handle a return

- On `WATCH_UNVERIFIED` or `READ_ERROR`, check the service, scope, instance,
  generation and freshness directly. Identify any unobserved time.
- On `COORDINATOR_ALERT`, check the named event and the original evidence.
  A standby receipt confirms delivery only. Keep the primary alert open.
- On `PRIMARY_REVIEW_DUE`, reconcile work and holds before the deadline.
  Only the responsible coordinator can acknowledge reviewed alerts or renew
  the window through the host's own tools. Never renew in a blind loop.
- Keep the service lifetime within the authorized monitoring budget. At
  completion or handoff, verify ownership, close through the approved host
  interface and preserve prior records. Test lost service and failed delivery
  before claiming unattended coverage.
