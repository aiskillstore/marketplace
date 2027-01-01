# Assignment contract

Root owns the assignment, route and acceptance. Specialists own their domain decisions.

## Prepare and check

1. Send the [Markdown contract](../assets/assignment.md.template) first to each Plex worker, including PM. Give it a specific title, one outcome and 1–5 observable checks (usually three). Keep the parent delivery check and owner visible.
2. Reference the canonical issue, spec, story or request. Preserve detailed requirements, baseline, unrelated edits and authority. List only settled dependencies. No extra tracker.
3. In Inputs give the absolute `Plex package:` path. For BMad use one `Workflow: bmad-build`, `Workflow: bmad-agent-po VALIDATE` or other exact catalog entry. Use `Workflow: none` for consultations and non-workflow tasks.
4. Validate Markdown on stdin before dispatch. Add `--read-only` for host Plan or a read-only request. Correct errors before launch.

   ```sh
   python3 <plugin-root>/skills/plex/scripts/check_assignment.py --resolved <root>/.plex/resolved.toml
   ```

Validation checks structure and declared routing only. Verify permissions, paths, readiness and live availability separately. Workflow-owned leaves use their installed recipe. Local coordination needs no contract.

For nested work, pass `max_agents`, unfinished assignments and planned batch. Check native capacity separately. Idle handles may occupy native slots but do not count as active Plex work. Preserve handles needed for fixes.

## Markdown format

- Send rendered Markdown as the message body, without an enclosing code fence.
  Native tool envelopes remain client-owned; Plex cannot control their rendering.
- Use the template's exact English headings and field keys; values may use the
  working language. Keep one contract per message, without a second JSON copy.
- Identity fields use `- **key:** value`. `revision` is a positive integer.
  Continue a field or list item on lines indented by two spaces; ordinary sections
  contain Markdown text. Use `- ` lists for inputs, paths, dependencies and artifacts;
  retain required empty sections without placeholder items.
- Acceptance uses consecutive `### 1` … `### 5` entries with `criterion` and `check`.
  Response Criteria uses the acceptance index with `state` and `evidence` fields.
  List fields (`evidence`, `attempted`) have an empty field line followed by
  indented bullets, as in the response template.
- Response sections: Summary; Evidence and Next for progress; Request and Next for
  needs-decision; Blocker for blocked; Criteria and Artifacts for completed.
  Request fields: `kind`, `question`, `attempted`, `recommendation`.
  Blocker fields: `constraint`, `evidence`, `resume`. Optional Notes holds role-specific
  findings and workflow activation/step evidence; reference longer artifacts.
- Duplicate/unknown contract headings or fields and malformed lists fail validation.
  Legacy JSON remains readable, including current `--assignment` files; do not
  restart work or rewrite historical files merely to change format.
  The checker still returns its small JSON diagnostic object; it does not rewrite
  files, intercept dispatch or replace semantic acceptance.

## Choose execution

| `execution.mode` | Purpose | Completion |
|---|---|---|
| `normal` | Implement a ready, bounded assignment | Criteria verified |
| `plan` | Resolve missing decisions before implementation | Accepted decisions and an actionable plan; no application edits |
| `goal` | Iterate implementation, checks and corrections toward a measurable result | Criteria verified or an evidenced stopping condition |

- Root includes `execution.reason`; in interaction `auto`, select without asking
  another mode question. User choices and host authority still take precedence.
- `normal` and `goal` require `readiness: ready`. `plan` may resolve
  `needs-specialist`; `blocked` assignments cannot launch. A plan assignment must
  have its own usable inputs even if the overall task awaits its result.
- Planning may precede a goal assignment. Reuse accepted decisions; do not add
  another planning cycle merely because the execution approach changes.
- Host restrictions override the assignment. In native Plan or a plan-only request, use read-only investigation and return a plan. Use `plan` with empty Writable paths. No writes, Build, deployment or implementation through children. Resume from the accepted plan only when execution is permitted.
- An active native Goal stays in its owning thread. Root maps the parent objective to checks, delegates bounded steps and verifies the whole result before completion. Respect pause and stop. Never clone the goal into workers or restart a finished workflow.
- `execution.mode` describes work only. Create a native goal only on explicit request with host support and permission. Never switch modes or replace a goal implicitly. Otherwise plan or iterate normally without claiming native activation or automatic continuation.
- During goal work, compare each iteration to the criteria and retain evidence.
  Follow the coordinator's existing retry/no-progress limits. Missing authority,
  an unavailable required specialist or a real workflow gate blocks dependent work.
- Scope/acceptance changes return to root; material technical conflicts outside
  the accepted design go to architect
  in BMad or PM in pnet. Root does not decide them; dev does not expand the goal.

## Context and return

- The coordinator owns its session state and passes each worker only the current assigned goal, inputs and boundaries; workers do not read or update the global queue.
- Reuse the same role's live handle for continuation. Send new decisions, changed
  evidence and the remaining question, not the full transcript again.
- Pass exact artifact paths/revisions from tool output. A missing input returns
  to its owner; a similar filename is not identity evidence. Correct the reference
  and resume the same assignment before accepting a check on a different input.
- Run independent assessments in parallel; pass accepted results before dependent
  implementation. Relay relevant conflicting conclusions to their decision owner;
  do not invent consensus or broadcast all history to every role.
- Return each criterion with evidence, changed paths and unresolved gaps. A native
  goal completes only after its own criteria pass; required independent acceptance
  still belongs to the assigned reviewer, QA or coordinator.

## Response contract

For new Plex-owned assignments, root attaches `assignment` (the current task label)
and a positive integer `revision`, starting at 1. Preserve them on continuation.
Root changes the revision when outcome, scope or acceptance changes; ordinary
progress does not. Keep the current contract in the conversation or an authorized
artifact area, not a new tracker. Reusing a handle does not reuse a previous task's
identity. Legacy input contracts remain readable; attach identity before using the
response check. Do not restart running work merely to add identity.

Return Markdown using the [response template](../assets/response.md.template).
All responses require `assignment`, `revision`, exact native `role`, `status` and
`summary`. Preserve role-specific findings and BMad activation/step evidence in
Notes or referenced artifacts; legacy JSON may retain additional fields.
Workflow-owned leaves retain their existing return formats; validate
the enclosing Plex-owned assignment only.
For new or materially revised BMad requirements, cite the installed generation,
semantic validation operation, project adapter used, findings and disposition.
Identify source requirements, load-bearing companions and current human decisions
by exact revision or one binding revision. Use existing Notes or evidence fields.

| Status | Required fields | Meaning |
|---|---|---|
| `progress` | Non-empty `evidence` list and `next` | New result or observation; continue without acknowledgement |
| `needs-decision` | `request` with `kind`, `question`, non-empty `attempted`, `recommendation`; `next` | A specific decision is needed; continue independent authorized work |
| `blocked` | `blocker` with `constraint`, non-empty `evidence`, `resume` | Dependent work cannot proceed; name what would unblock it |
| `completed` | `criteria` covering every acceptance item as `passed` with evidence; `artifacts` list | Ready for acceptance, not automatically accepted |

`criteria` entries use a unique 1-based `index`, `state` (`passed`, `failed`,
`pending`) and `evidence` list. Passed/failed require evidence; pending may use an
empty list. Intermediate responses may omit criteria or report a subset. Artifacts
may be empty for consultations. A reviewer can complete an assignment that finds
bugs: its criteria require findings, not a positive verdict on the implementation.
`request` is allowed only for `needs-decision`; `blocker` only for `blocked`.
`completed` cannot contain an unresolved request or blocker.

### Implementation acceptance

- Honor explicit review requests and mandatory project/workflow gates. A human waiver applies only to optional Plex review.
- Low risk: docs, mechanical edits or isolated reversible fixes with focused checks and no shared impact. Verify locally without a separate reviewer.
- Require independent review for new behavior, shared contracts, security, permissions, data integrity, migrations, deployment changes or uncertain impact. Risk outweighs diff size.
- Count completed independent Build review once. Match candidate, requirements, coverage and findings. If covered, do not redispatch. Send only uncovered risk or material changes to `reviewer`.
- Use one focused correction pass and rerun affected checks. Repeat full review only for broad impact or a requirement. Block recurring unresolved findings without new evidence.
- Close when acceptance and terminal checks pass. Add QA only for uncovered behavior or an explicit requirement.

### Parent outcome and terminal delivery

`completed` closes only the assigned work. Root frames the user's parent outcome
and retains its terminal owner and outcome-specific check in the existing handoff;
the coordinator owns integration and closes that outcome only after the check has
evidence. A completed prerequisite remains complete but does not prove parent
delivery. For example, a passing build can complete a prerequisite; when the parent
outcome is a running deployment, confirm the requested release is running on the
named target before reporting delivery.

Root checks a returned object before accepting it or using it as a dependent input:

```sh
python3 <plugin-root>/skills/plex/scripts/check_assignment.py --resolved <root>/.plex/resolved.toml --assignment <current-assignment.md>
```

Pass the response on stdin. For an in-chat contract in Bash, use
`--assignment <(printf '%s' "$assignment")` with the original Markdown in
`$assignment`. Use an existing readable file or an in-memory pipe in read-only
mode. Never create a temporary file in Plan. The checker is read-only.
A valid structure does not prove evidence, scope containment, progress, delivery or
acceptance. It does not intercept native dispatch. Inspect actual evidence and the
host completion event before closing work; a progress message is never completion.

## Execution ownership

- Root defines the result, boundaries, required decisions and acceptance. Dev or
  DevOps owns routine technical steps within that accepted assignment: command
  syntax, parser corrections, targeted checks and already authorized local setup.
- Escalate a material change to scope, acceptance, write ownership, shared
  invariants or authority. A routine implementation choice needs no new intake,
  additional approval or assignment revision. Preserve actual workflow gates.
- A broken preferred tool is a dependency to diagnose, not automatically a new
  product task. Use a supported equivalent route within existing authority when
  it satisfies the same checks. Escalate if none exists; changing the tool itself
  requires an accepted scope amendment or separate task.
- Block only dependent work. Waiting for a measurement, review or release must
  not stop independent authorized implementation. Report unchanged blockers once;
  resume on new evidence or a concrete decision rather than collecting unrelated
  observations to appear active.

## Coordinator supervision

- Track the next observable acceptance milestone and latest verified result in the
  existing assignment/checkpoint. Match checks to the actual criteria; component
  tests alone do not prove an integration outcome.
- When successive reports leave the same milestone unresolved without new
  evidence, inspect the referenced diff, artifact or check. Request the missing
  integration, attempted step and next discriminating check from the same executor
  only if that readback leaves them unresolved. Reuse the answer on unchanged polls.
  Messages and tool waits alone do not establish progress or completion.
- If implementation is advancing within scope, let that executor continue without
  repeated status requests. Otherwise obtain a concrete changed technical step;
  route only a demonstrated unresolved decision to its owner. Do not restart Build,
  add a manager cycle or stop a live worker solely because the task is taking time.
- Prefer completion notifications. Otherwise use interruptible waits; after an
  unchanged timeout, double the next wait up to the host limit or next required
  update. Reset on new evidence or user input. A timeout alone triggers no ping,
  reassignment or restart. Waiting on workflow children is not evidence of drift.
  Honor host update cadence; distinguish activity from verified results.

## Help and continuation

- Apply execution ownership above. Ask for help on a demonstrated material
  uncertainty before expanding scope or repeatedly guessing. `attempted` records
  relevant observations/checks, not a required number
  of failed experiments. A confirmed contradiction can be escalated immediately.
- Route `request.kind`: `context` to the input owner; `scope` to root for reconciliation with the request; `technical`
  to BMad architect or pnet PM; `permission` to its actual authority owner. Root
  routes decisions, not substitutes for the required specialist. A recommendation
  is not authorization; `auto` preserves real gates.
- Return the decision, changed input/evidence and next check to the same executor.
  Preserve its write ownership. Do not spawn another dev or change models merely
  because it requested help.
- Resume a repeated problem only with a concrete change in evidence, input or
  decision. Reuse an already supplied answer instead of opening another routing
  cycle. Compare canonical reference, affected criterion and cause across task
  labels; renaming/revising a task does not reset the problem's history.
- Keep existing retry and installed workflow rules. If the same problem remains
  without new evidence, preserve partial results and report the actual constraint;
  do not repeat the whole workflow or create a manager consultation loop.
- Return response-format errors once to the same author with exact diagnostics.
  The author may correct the envelope while retaining previously verified evidence
  and its original source, revision and provenance. Do not rerun unchanged work or
  checks, or invent evidence on the author's behalf; repeat them only when the
  evidence changed or became invalid. If the correction is still invalid, retain
  partial evidence and report the validation failure.
- Send concise event-driven progress for a completed check/criterion, new risk or
  needed decision. Include what changed, evidence and next step. Do not repeat an
  unchanged update, wait for an ACK, or start a periodic manager review. No timer,
  execution timeout or model budget is introduced. Silence during a blocking tool
  call alone does not establish drift. Report unavailable live messaging honestly.
