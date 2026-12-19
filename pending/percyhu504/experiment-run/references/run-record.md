# Reusable experiment record

Use the project's tracker or adapt these fields in the experiment workspace.
This record captures decisions and evidence. It cannot grant permission,
start jobs or configure a scheduler.

## Study

| Field | What to record |
| --- | --- |
| Study ID and goal | Stable identifier, question, deliverable and definition of done |
| Plan approval | Exact plan revision, settled research question and evidence of human confirmation |
| GPU authorization | Record the human grant separately, with covered devices, operations, limits and remaining budget. Mark missing permission explicitly or record CPU-only scope. |
| Scope | Approved actions, data roles, access limits, resource ceiling, deadline and stop conditions |
| Inputs | Code and data revisions, environment, effective command, configuration and signatures |
| Comparison, if applicable | Controls, metric, aggregation, selection rule, ties and when held-out access may open |
| Verification | Required checks, expected outputs, evidence locations and who accepts them |

## Tasks and dependencies

Give each independently verifiable unit a stable task ID. Identify the first
step that needs each input. Record which independent work can proceed in parallel.

| Task | Depends on | Output | Recovery boundary |
| --- | --- | --- | --- |
| Prepare inputs | Approved inputs and access | Versioned input manifest | Rebuild only invalid inputs |
| Execute a branch | Its own verified inputs and launch checks | Outputs and completion record | Reconcile the active attempt before retrying |
| Verify a branch | That branch's outputs | Checks and integrity evidence | Repeat validation on saved outputs if possible |
| Produce a report | Required verified branches | Versioned report and coverage table | Regenerate from verified results |

Add separate records for any concurrency trials. Count them against the same
resource budget and retain their outcomes separately from study results.

## Ownership and monitoring

- Name one coordinator and record the allowed actions, maximum simultaneous
  delegates and scope of each assignment. Separate competing writers.
- Record the active controller, production queue, registered probes, resource
  scheduler, pending event sources and coordinator health check where available.
- Note the observation method, unmonitored signals, last confirmed update,
  next decision, responsible owner and deadline. An observer may forward one
  bounded result. Only the coordinator acknowledges reviewed alerts.

## Attempts and handoff

Keep one row per execution. Assign a new attempt ID and output directory for
a retry. Preserve prior records and redact credentials from commands and logs.

| Task ID | Attempt ID | Evidence | Next action |
| --- | --- | --- | --- |
| branch-a | a01 | Matching inputs, exit record, verified output hashes | Reuse the accepted result |
| branch-b | a01 | Live scheduler ID, owner and recent progress | Continue observation |
| branch-c | a01 | Last observation only, no confirmed exit | Resolve UNKNOWN before retry |

Record the remaining wall time and resource limits, unchanged retries and
repair rounds already used, unresolved alerts and decisions needing authority.
Keep report versions separate from executions. At closure verify expected
outputs, outstanding issues and released reservations. List missing work
explicitly whenever coverage is incomplete.
