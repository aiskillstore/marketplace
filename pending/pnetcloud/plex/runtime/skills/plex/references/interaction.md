# Interaction policy

## Select the mode

- Use the Codex chat selection when set, otherwise read `interaction` from the applied snapshot; default: `balanced`.
- An explicit user choice overrides it for the current task only. Do not rewrite configuration.
- Pass the effective mode and rules in every handoff, including nested work.
- This is a coordination policy, not a universal BMad CLI flag.

| Mode | Behavior |
|---|---|
| `interactive` | Involve the user in discovery and meaningful choices. Use the workflow's interactive route; reuse supplied facts. |
| `balanced` | Resolve routine choices from requirements, code and conventions. Record reversible assumptions. Ask only for unresolved consequential user decisions or applicable checkpoints. |
| `auto` | Do not ask or wait. Complete authorized work; return assumptions, open decisions, partial results and blockers. Missing answers block dependent work only. |

## Route choice

- In `interactive`, root presents materially different routes with a recommendation.
- In `auto`, root selects independently without optional route questions. `balanced` keeps the policy above.
- Reuse settled routes. Route selection grants no workflow approval.

## Workspace ownership

- Existing uncommitted changes alone do not require confirmation. Work in the selected checkout; record its initial status and relevant pre-existing diff before assigning writes.
- Assign task files and preserve all pre-existing changes, including unrelated hunks inside assigned files. File ownership does not imply ownership of their entire diff.
- Pass this authorization, the initial state and write scope to every writer and workflow. A dirty-tree-only confirmation is already answered by this policy; it grants no other approval.
- Re-read affected files before editing. A conflicting concurrent edit or changes that cannot be separated block only the affected work; continue independent assignments.
- Do not create worktrees, switch branches, stash, reset, clean or commit to satisfy a clean-tree check without explicit authorization for that operation.
- Branch mismatches, production restrictions, missing task authority and required reviews remain separate checks.

## Questions and blockers

1. Subagents return questions to the coordinator with evidence and resume context. No direct user questions or polling.
2. Verify the blocker's source and applicability against requirements, prior user
   decisions and the reached workflow branch. If an evidence method is unavailable
   or fails for a method-specific reason, use a supported alternative within the same
   authorized action and scope, preserving acceptance and required checks; do not
   request permission solely to change methods. A host denial, changed action,
   scope or effects, boundary crossing or unclear authority goes to the actual
   authority owner.
3. Answer from existing authority, including the workspace policy above. Cite that authority to the executor; do not ask again for an already authorized action. Never fabricate consent.
4. Relay unresolved user decisions in `interactive` or `balanced`. In `balanced`, group necessary questions into one concise request with a recommendation.
5. Continue independent work while an answer is pending.
6. For a required checkpoint, resume the same assignment after an actual answer or an authorized headless transition. In `auto`, block only dependent work if neither exists. Report the missing decision and preserve completed artifacts.

Incomplete requirements are not approved implementation inputs.

## BMad execution

For bounded artifact work in `balanced` or `auto`:

- Explicitly request native headless execution **only if the installed workflow supports it**.
- Supply intent, inputs, output location, scope and acceptance criteria.
- Follow its actual headless contract and complete/partial/blocked semantics; record assumptions.

In `interactive`, use the workflow's interactive contract.

If headless execution is unsupported:

- Follow the actual rendered route. Being a subagent does not imply headless support.
- Do not invent flags, force oneshot or skip required reviews/validation.
- Verify early-exit conditions before escalating a checkpoint.

## Authority

All modes preserve host permissions, write ownership, user exclusions and required checks/reviews.

- `auto` grants no publication, destructive-action, scope-expansion or analyst-research authority.
- Report observed execution and checks; do not promise unattended completion.
