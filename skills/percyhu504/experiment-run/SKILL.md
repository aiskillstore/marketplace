---
name: experiment-run
description: "Run, monitor, and resume long-running experiments from a human-approved plan once the research question is settled. Use for readiness checks, shared multi-GPU scheduling, event-driven monitoring, failure recovery, and result verification or reporting. GPU use requires explicit human authorization for the run."
---

# Experiment Run

Start from a settled research question and the exact plan a human approved.
Use the project's verified runner, data policy and experiment rules. The
bundled scripts provide advice and read-only observations. They cannot
enforce a budget, allocate hardware, launch a job or certify a result.

## Before execution

1. Identify the approved plan revision and the user's requested action.
   If the question is open, the plan is a draft or approval is unclear,
   identify the missing decision and wait for human confirmation before
   launching. Keep readiness reviews and status checks read-only.
2. **Require explicit human authorization before using a GPU.** The user
   may approve the plan, grant GPU use and request execution in one message.
   A verified, still-valid human grant for this run also suffices. Plan
   approval alone, idle hardware, a scheduling recommendation, an example
   in the documentation or a subagent's decision cannot grant GPU access.
3. Check that the grant covers the intended devices or pool, operations
   and budget. Apply it to GPU canaries, pilots, production, probes, retries
   and resumed work. Reuse valid permission within scope. If absent, expired
   or insufficient, explain what is needed and ask the human before using
   those resources. Continue only independent, authorized work.
4. Keep the approved design fixed. If the comparison, data roles or selection
   rules must change, pause affected work and obtain approval for the revision.
   GPU permission does not extend data access or authorize downloads.

| Request | Do this | Stop at |
| --- | --- | --- |
| Check readiness | Compare the approved plan with dependencies and available capabilities. | Gaps, resource needs and the first runnable step. No dispatch. |
| Run | Verify plan approval and applicable permissions, then apply the checks below. | Verified completion, handoff or a concrete limit. |
| Check status | Read the active attempt using [monitoring](references/monitoring.md). | Evidence, uncertainty and next check. Leave jobs untouched. |
| Resume or repair | Reconcile ownership and outputs before acting. | Only the authorized recovery scope. |
| Report | Validate saved outputs against the expected runs. | Findings, limitations and evidence links. |

## Translate the approved plan into tasks

1. Extract the question, baseline, variables, controls, data roles, metric,
   aggregation, tie rule, expected configurations and stopping criteria from
   the plan where applicable. Flag material gaps instead of guessing.
   Keep held-out evaluation sealed until selection is locked and access is
   authorized. Never tune on that evaluation.
2. Map the work into independently recoverable steps. For each serial edge,
   name the first consumer and the input, safety check or access rule it needs.
   Inspect loops inside jobs. Independent fits can proceed before a joint
   analysis once their own prerequisites pass. Resource limits affect placement.
3. Estimate the earliest time each expensive resource can start. Overlap
   authorized CPU preparation with unrelated checks. Reserve enough host
   capacity for ready work. For shared GPUs read [rollout](references/rollout.md).
4. Compare the plan with the real entrypoint, its limits and the output verifier.
   Request independent review for material changes to selection, access,
   concurrency safety or recovery when available. Reuse applicable reviews.

## Run within scope

1. Use the project's manifest or this [run record](references/run-record.md).
   Record the approved inputs, code revision, scope, owner, budget, stops,
   commands and checks. Keep study, logical task, execution attempt and report
   version separate. Give each new attempt a fresh output directory.
2. Verify authority for the actions involved, including compute, downloads,
   paid services and restricted data. Check the actual launcher, worker,
   reservation, state reader and verifier. If one is missing, identify what
   is blocked and keep independent authorized work moving.
3. For a batch, progress through applicable checks in order. Start with focused
   tests, then a synthetic CPU path, the real CLI in a fresh process, an
   authorized hardware canary if needed, one small real-input pilot with
   held-out data closed, then a small representative matrix before bulk runs.
   Record evidence or why a step is inapplicable. Reuse a pass only when its
   inputs, code, environment, interface and scope still match.
4. Verify the first useful update, finite values, state writes, and checkpoint
   reload where applicable. An initial successful epoch confirms startup.
   Check [monitor coverage](references/monitoring.md) before a long wait.
   Track preparation, resource wait and time to first update separately.
5. Keep one coordinator responsible for decisions and budgets. Delegate only
   where allowed, with bounded context and disjoint write ownership. Keep
   routine sampling local. A status question leaves the original task intact.
   Hand off a live job only to a verified owner or document the monitoring gap.

## Reconcile before retrying

On a disconnect, stale signal or failure, first check explicit holds. Compare
the scheduler job ID or host, boot, PID and start time with the active owner.
Check leases, process groups, original exit records, output integrity, access
history and remaining budgets. Preserve prior attempts and failures.

| Evidence | Response |
| --- | --- |
| Live, matching owner | Reattach to observation. Avoid duplicate work. |
| Verified success for the exact inputs | Reuse the result and record its origin. |
| Missing or conflicting evidence | Mark UNKNOWN. Resolve the conflict before reuse or retry. |
| Reproducible code or configuration fault | No unchanged retries. With repair authority, fix the cause and run a focused check. |
| Confirmed transient failure | Retry only within the authorized limit after verifying safe restart and released ownership. |
| Data access violation or operator hold | Preserve evidence, pause affected work and escalate to the owner. |
| Broken report | Regenerate from verified saved results where possible. |

Count unchanged retries and repair rounds separately across sessions. Give
every new execution a distinct ID. Never change the comparison, add seeds or
relax safety limits to recover a job. Report a blocker with its evidence,
owner and next check when authority, evidence or budget runs out.

## Verify and report

Compare expected and observed coordinates, including missing and failed cases.
Check final status, hashes, configuration, metrics, reloads, selection lock,
access history, released reservations and open decisions as applicable.
Separate a technically complete run from evidence of an improvement.
Report measured results, uncertainty, resource use, deviations and gaps.
Distinguish simulations, hardware checks and production outcomes.
