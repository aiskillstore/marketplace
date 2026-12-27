# BMad workflow execution contract

Plex coordinates bounded assignments using actual installed BMad skills.
Root owns readiness, routing, execution approach and acceptance. Use the checked
snapshot's `workflows` map to select the shortest route. Hand off only the selected
entry, purpose, exact inputs and expected output. Resolve that entry through the
host's active inventory. Missing or tied copies block only the affected assignment.

## Select the entry

| Assignment | What the executor receives |
|---|---|
| Product, design or architecture document | Owning persona, artifact, create/update/validate intent, sources and decisions |
| PO task | Persona, exact operation, ticket/spec IDs, revision, tracker and allowed writes |
| Build or Build Auto | Direct skill, one ticket/link, exact plan path or concrete change, behavior, checks and any explicit route/review selection |
| Standalone review | Direct skill, exact diff/PR and spec path or explicit no-spec intent |
| DevOps | Project procedure, revision, target, checks and authority for each operation |
| Read-only consultation or diagnosis | Read-only Plex question, evidence, decision needed and stopping point |

DevOps and read-only Plex consultations do not activate BMad. A diagnosis-only
assignment returns the cause, evidence and next step without starting implementation.
For an explicit BMad request follow the requested skill's real entry and permissions.

For a direct workflow, enter that skill without a persona prerequisite. For a
persona/menu request, activate the declared persona and dispatch the supplied
operation. An optional `operation` is a persona-local menu code. Its absence
does not prove standalone eligibility. State the mode in the existing outcome/inputs.
Keep the installed entry, activation and return contract. Do not copy its menu.

For document requests, dispatch the owning persona with the artifact and intent.
Let it invoke its installed document engine (bmad-facilitate in 7.2). Keep the same requirement IDs from
source through checks. A missing required tool blocks only the affected operation.

Read and follow the installed skill's activation, customization, runtime and workflow
instructions. Resolve actual menu entries, rendering commands, review stages and
references there; do not duplicate version-specific details in this plugin. Supply
an explicit intent, input paths, scope, ownership and acceptance criteria. Dispatch
directly when the installed skill permits; do not ask for a menu choice already
supplied. Return ambiguous assignments to the coordinator.

Use PM for product requirements and explicitly assigned bounded PM product/spec
workflows; use PO for ticket slicing, board/tracking, replanning and its cataloged
spec/task workflows. Use Architect for material technical decisions when needed,
rather than before every implementation.
Build reuses concrete accepted requirements. If absent, the selected spec workflow
or a Build route whose installed contract supports minimal-spec work produces them
before code; otherwise resolve missing requirements before implementation. Do not
automatically create a PRD, epic, story or duplicate specification. A technical plan
for unchanged requirements does not trigger a new requirements validation. Respect the
selected workflow's planning, review and human gates; do not create a competing team
or skip its stages. Route questions
follow the shared interaction policy, reuse settled choices and never bypass a
genuine checkpoint. QA is a test-generation assignment, not a mandatory stage for
routine checks.

Only the coordinator assigns Plex work and integrates results. Dependencies between
artifacts do not authorize children to spawn other roles. Nested delegation requires
explicit host and handoff authority. Use a sequential fallback only when the installed
workflow documents one; otherwise report the blocker. Record actual model routing
instead of assuming nested agents follow Plex settings.

Assign one writer per file or artifact. Reviewers may write assigned review artifacts
but must preserve application code. Relay user-owned decisions and unresolved gates
to the coordinator; a recommendation or elapsed time is not approval.

## Existing changes and confirmation

- Apply the shared interaction policy's workspace authorization before entering a workflow. Include it and task ownership in the handoff; do not assume a worker remembers the root's context.
- A checkpoint asking only whether work may proceed in a dirty tree is already answered: preserve existing changes and proceed with the authorized task. Cite the policy and baseline; do not ask the user again, report a dirty-tree-only blocker, or change checkout to make the tree clean.
- This does not answer a branch mismatch, overlapping ownership, production write restriction, unresolved requirements or a distinct approval. Inspect the actual reached condition rather than ignoring every `HALT`.
- Review the task's changes against the recorded baseline, not the repository's entire dirty diff. Do not commit or publish existing or task changes without that operation's authorization.
- Do not modify installed BMad steps or invent customization keys. If a different enforced condition remains unsatisfied, report that specific blocker under the effective interaction mode.

## Activation and entry evidence

Apply only to BMad assignments.

| Executor | Required startup |
|---|---|
| analyst, pm, po, ux, architect, dev | Persona/menu entry: activate its persona, then dispatch the selected operation/workflow. Direct entry: follow the selected skill's actual entry and activation contract |
| reviewer | Activate the assigned review workflow directly |
| Workflow-owned leaf | Execute the supplied technical recipe; do not restart a persona or parent workflow |

- Resolve the actual installed skill and project customization.
- Execute its activation steps and required resolver/renderer commands. Use a fallback only when that skill documents it.
- Report persona activation after its activation steps complete; report workflow entry after reaching its first applicable step.
- Cite the resolved skill path, workflow/operation, reached step and command/result references. A label or greeting is insufficient.
- Send evidence once available; include it in the final return. Do not wait for acknowledgement.
- Missing/ambiguous skills, renderer failure or `HALT` block that route. Do not run raw workflow templates or install substitutes.
- Build owns its applicable investigation, plan generation, implementation, review and fixes. Upstream planning is input, not permission to skip Build steps.

## Models and nested workers

The root keeps its session model and permissions. Persona executor models and
reasoning come from the checked native configuration. Launch standalone code review
with the dedicated reviewer's configured model, not the cheaper dev model. An
explicit inherit profile keeps host/session defaults; do not silently override it.
If the chosen profile does not provide the requested review capability, report the
mismatch before launching instead of claiming a stronger review model was used. Selecting a persona model
does not establish the model of workers launched inside its workflow.

Where a supported, applied workflow adapter configures nested launch points, use
its resolved model/effort for that stage and preserve the BMad task and context.
Do not invent stage settings absent from the applied configuration, hardcode model
names from an example, or silently substitute another model. Report requested
routing that the host or adapter cannot apply; report inherited execution as inherited.
Implementation handoffs and review-lens recipes are customization points, not proof
that automatic nested routing is already installed.

In build `full`, a separate implementation worker can use a separate model/context;
in `oneshot`, implementation remains in the workflow owner's session. Model selection
occurs at agent launch, not as an assumed switch within an existing session.

Nested implementation and review workers are technical executors, not persona
sessions. Never dispatch implementation to a wrapper that restarts `bmad-build`,
or a review lens to a wrapper that restarts `bmad-code-review`. Keep the workflow's
leaf prompt, permissions and model requirements. When it requests a fix from the
same implementation worker, resume that worker rather than launching a new workflow.

## Workflow ownership and bounded returns

Root chooses the assignment’s normal/plan/goal approach under the shared
`skills/plex/references/assignments.md` contract. Native client modes are optional:
retain ordinary planning or criteria-driven execution when unavailable. They do
not grant workflow, write or delegation authority. In a plan-only turn, stop at the plan.
Keep an active host goal with its owner. Reuse accepted spec/plan inputs;
do not add a competing plan or review cycle around the selected build workflow.

For suitable unattended implementation in interaction `auto`, select installed
`bmad-build-auto` explicitly and verify its entry/dispatch. It owns one iteration,
not a perpetual outer loop. Follow its rendered launch/wait and terminal-status
protocol, including mandatory nested agents and actual capacity constraints. Do
not detach workers or restart the whole workflow automatically. If unavailable,
ordinary Build is usable only through its supported authorized route; preserve
real checkpoints. Native Goal absence is not a workflow blocker.

Nested handoffs include active-assignment counts and native capacity separately.
`max_agents` caps concurrently unfinished Plex work, not every prior launch.
Completed assignments do not consume that cap; idle handles can
still consume native thread slots. Inspect both before reporting a capacity gate,
and preserve handles required for fix resumption.

A `dev` assignment can own the entire installed build workflow, including nested
implementation and review. Return completed layers and evidence for
[implementation acceptance](../../skills/plex/references/assignments.md#implementation-acceptance).
Nested reviewer models follow the installed workflow's requirements, not an assumed
mapping to `plex-reviewer`. Do not assign workflow-owning wrappers as leaf reviewers
when that would recursively start the workflow. Report model or concurrency conflicts.

A review handoff identifies the exact diff source, optional spec path, or explicit
no-spec intent. A missing spec argument does not mean permission to choose no-spec.
Keep the user's target; do not scan unrelated stories to find another assignment.
Read additional context only for concrete dependencies or suspected defects.

Use only stages on the selected rendered route; do not import full-route review
layers into a shorter route. Apply the question/early-exit check in the coordinator's Quality checks
before relaying a gate. Returns cite the reached step and condition, exact question,
artifact paths and resume context. Preserve required cycles and real human gates;
missing resume context is a blocker, not permission to skip one.

For evidence-based build reviews without a minimum finding count, use `plex-setup`
and its `references/bmad-review.md` for the explicit project customization.
Until applied and verified in the rendered workflow, installed review prompts remain
authoritative; handoff prose alone does not change them.
