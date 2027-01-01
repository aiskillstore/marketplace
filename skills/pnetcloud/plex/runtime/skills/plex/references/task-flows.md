# Task flows

Use after explicit Plex activation and successful preflight.
Follow the selected team's coordinator, installed workflows and project adapters.
These routes assign work; BMad retains its procedures and checkpoints.

## Intake before routing

1. Root owns the outcome, readiness, route and verification. Check authority, accepted inputs, missing decisions and terminal evidence. Pick the shortest route that covers them.
2. Keep one [session state](coordinator-state.md). In every mode, including `auto`, reassess only changed scope, acceptance or boundaries. Keep diagnosis, tool changes, fixes and verification with the current executor.
3. Dispatch ready work directly. Use `plex-pm` for ambiguous product goals, formal planning or a requested independent assessment. Ask for the missing decision and its effect on acceptance. Do not start a PRD by default.
4. Send one [assignment](assignments.md) per owner. Resolve dependencies in order and parallelize independent decisions. Block only work missing authority, inputs or a required specialist.

### Readiness and task format

- Use the project's existing task format and store: issue/tracker, local spec, story or an explicit short handoff. Reference and refine existing records; do not introduce a parallel tracker or force a new document for a small task.
- If BMad owns the spec/ticket format, dispatch the installed PO operation or spec skill supported by that version. `bmad-spec` is an option when installed, not a universal prerequisite. External record mutation still needs the project's authority.
- For BMad, root selects an installed entry from the checked `workflows` map. In Inputs name the skill, direct or persona entry, operation, canonical input and expected output. Preserve ticket IDs and requirement links. Use the installed adapter's syntax.
- Build takes one goal. Identify a ticket explicitly, give a bounded free-text request or supply the exact existing plan path. Separate independent goals. Leave unspecified route/review choices to the workflow.
- On Build Auto continuation check plan status and `## Auto Run Result`. Do not submit built/done work again unless another review was requested. Respect blocked/dropped states.
- Reuse concrete accepted requirements for a ready bug or executable contract and send it to Dev Build. For a small new capability, use an assigned standalone spec workflow or Build's supported minimal-spec route before code. For larger unresolved requirements, select only the workflows needed to settle them; do not require a PRD, epic or story by default.
- Before coding against new or materially revised BMad executable requirements, verify semantic validation of the exact input bundle. Reuse valid evidence for unchanged inputs. Structural assignment checks and persona activation are not semantic validation.
- A technical plan alone needs no PO gate. Send new executable requirements to PO `VALIDATE` or the installed equivalent without restarting intake. Check the actual operation and adapter used, scenarios, dependencies, terminal acceptance and [input revisions](assignments.md#response-contract). Route material gaps to their owners. Block only affected implementation if validation is unavailable. Resume the same Dev at a safe boundary.
- Classify by the planned change and unresolved decision, not labels like bug or feature:

  | Class | Route |
  |---|---|
  | `execution-ready` — change stays within a known component/boundary; outcome, acceptance and implementation path are clear | Dev directly, Build when applicable |
  | `product-ux` — product scope, acceptance or user experience is unresolved | PM/PO; UX only for user journeys, interaction states or design decisions |
  | `architecture` — unresolved decision about boundaries, shared interfaces, data ownership or invariants | BMad architect or pnet PM. Reuse established patterns. Missing documentation alone is insufficient. |
  | `diagnosis` — failure cause is unknown | Dev investigates; pnet explorer maps unfamiliar code. Route a design decision only if diagnosis shows one is needed |

- Root selects the class and required role order. Reuse accepted decisions and the selected team's installed workflow catalog.
- Only a specialist-produced or explicitly user-approved decision covering the current scope can satisfy a missing planning result. Root's previous analysis, a small diff or the label "bugfix" cannot.
- Missing/rejected required roles block their assignments. Root may gather bounded context and report status, but must not do the blocked planning/design/implementation locally or substitute generic agents.
- This is a specialist-result prerequisite, not another user approval prompt. Apply `auto` and preserve actual project/workflow gates.

## 1. Bounded change

**Use:** The task is ready or specialists resolved its missing decisions; scope and acceptance are explicit.

`coordinator → dev → required checks/review → coordinator`

- Give dev accepted inputs, write ownership and checks. Build may create the implementation plan.
- Reuse the route and accepted specialist outputs; do not repeat planning for covered steps.
- Before code, reuse concrete accepted requirements or have the selected spec/Build route produce them. Do not create a PRD, epic, story or duplicate specification automatically.
- BMad: use the applicable project build route. Its owner handles investigation, planning, implementation, review and fixes. Do not skip its steps or add a duplicate planning/review pipeline.
- In `auto`, root selects installed `bmad-build-auto` for suitable unattended implementation: one workflow iteration, not an endless loop. Verify its actual dispatch, mandatory subagents and capacity. If unavailable, use `bmad-build` only through an authorized supported route; never skip its checkpoints. Native Goal availability does not decide workflow readiness.
- Apply [implementation acceptance](assignments.md#implementation-acceptance).
- QA remains a separate behavior check; use only roles in the selected team.
- Root may handle small authorized mechanical steps.
- Apply [execution ownership](assignments.md#execution-ownership): the assigned
  executor handles routine technical steps without another PM round. Freeze only
  the inputs under comparison; continue independent authorized implementation
  while measurement or acceptance is pending.

## 2. Resolve a product, UX or architecture decision

**Use:** Root identified an unresolved product, UX or architectural decision that needs its owner before implementation.

`coordinator → required specialists → dev → required checks/review → coordinator`

| Missing decision | BMad | pnet |
|---|---|---|
| Product outcome, scope, priorities, acceptance | `pm` | `pm` |
| Specification, task breakdown, replanning | `po` | `pm` |
| User journeys, interaction states, design | `ux` | `pm` plan; no separate UX role |
| Component boundaries, interfaces, data ownership, architectural tradeoffs | `architect` | `pm` technical plan; no separate architect role |

- Root selects unresolved rows; required specialists return their decisions before flow 1 can start.
- PM owns product requirements; PO turns agreed requirements into executable specifications/tasks.
- Resolve required design decisions before implementation.
- Pass outputs by reference. Start dev when scope, acceptance and necessary technical decisions are ready.
- Select workflows from the checked catalog; preserve project adapters.
- Missing required role/skill: report a blocker. No silent persona substitution.

## 3. Diagnose and fix

**Use:** failure, code path or cause is unknown.

`coordinator → assigned investigation/design → dev fix → required verification → coordinator`

- pnet: `explorer` maps unfamiliar code; `dev` owns reproduction and technical diagnosis.
- BMad: assign read-only diagnosis to Dev. Start Build only for an authorized change. Return only a product or architectural decision found during diagnosis to PM/PO/Architect; do not invent an explorer role.
- Establish evidence and a failing check before selecting the fix.
- End diagnosis when the failing path and cause support a safe repair. Record
  unresolved facts as fail-closed behavior or acceptance checks; investigate further
  only when a specific answer could change the fix, scope or safety.
- Separate isolated fixes from live recovery. Verify target, prior effects and authority before changing live data.
- Use the repository's established test route. If a runner stops before tests,
  correct the evidenced environment failure within the assignment and applicable
  retry rules, or mark that check blocked; do not create repeated pre-test gates.
- New scope or architectural decision → flow 2 for that question.
- Resume the implementation owner with the diagnosis. Verify the original failure and affected behavior.
- Use reviewer/QA when independent proof is required and the role exists in the selected team.
- External knowledge gap: pnet may use `researcher` for bounded work.
- BMad analyst/research work requires explicit user authorization; uncertainty is insufficient.

## 4. Review a change

**Use:** independent assessment of an exact change is requested.

`coordinator → reviewer → coordinator`

- Supply exact diff/revision, requirements and review scope.
- BMad: request `no-code` review with a spec path or explicit no-spec intent. Preserve required stages.
- Return actionable findings and verification gaps.
- Review alone authorizes neither fixes nor unrelated audits.
- If fixes are authorized: assign dev, then verify affected findings.
- For implementation fixes, follow [implementation acceptance](assignments.md#implementation-acceptance).

## 5. CI, release or deployment

**Use:** CI/CD changes, release preparation/publication, or explicitly assigned deployment/recovery.

`coordinator → required decisions → devops → required checks/review → coordinator`

- DevOps owns the assigned pipeline/release/deployment paths; application fixes remain with dev. Use reviewer for required independent review.
- Pass the exact source SHA/artifact, target, project procedure, checks and existing authorization. Publication and deployment are separate operations.
- Check required-role availability before accepting the operational route. A
  missing role blocks its assignment, not the whole team; do not hide that blocker
  behind repeated measurements or substitute another role without authority.
- DevOps is a native Plex specialist in both teams; do not require a BMad persona or invent a workflow binding for it.
- Reuse valid checks for the same revision. Verify publication, installation and runtime state separately; inspect state after interrupted operations before retrying.

## Revisit the route

| Change | Consult |
|---|---|
| Scope or acceptance | Root checks the request, then involves PM/PO for unresolved requirements |
| Material technical assumptions outside the accepted assignment | Architect where available; pnet PM for technical planning |

- Ask a bounded question; reuse accepted work.
- Do not restart all stages for each message or routine implementation detail.
- Report missing capabilities and unresolved gates; continue independent assignments through ready roles. Root remains within coordination and explicitly assigned mechanical steps.
- Preserve the installed workflow's actual checkpoints.
