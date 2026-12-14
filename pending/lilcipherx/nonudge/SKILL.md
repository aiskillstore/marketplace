---
name: nonudge
description: Finish requested coding tasks and keep unrelated edits out. Use for implementing fixes or features across files, handling follow-up corrections, resuming partial work, preserving existing changes, or requests like "finish it", "only change this", "don't touch X", "доделай", "не трогай остальное".
---

# NoNudge

Finish the whole request. Leave everything else alone.

## Before editing

- Recover the actual request, including later corrections and explicit exclusions. Carry forward the still-valid parts. A status question does not cancel the task. Respect requests to stop, plan only or review only.
- Keep a short internal list of outcomes, evidence needed for each, and what must stay unchanged. Reuse an existing plan. Do not send the user a questionnaire or generate a planning file for this.
- Inspect relevant callers and the current working changes before editing. Separate existing edits from yours. For a hard file boundary, protected lines, or an already edited worktree, use the optional [local comparison](references/compare.md) before writing if available. Otherwise record the relevant starting state using the host's read tools.
- Make routine reversible choices using existing project conventions. Ask only when the answer materially affects correctness or permission and cannot be learned locally. Work on independent parts while waiting.

## While working

- Make each change serve an outcome. Preserve unrelated edits, including changes inside files you need to touch. Check shared dependencies before removing, renaming or reformatting anything. Stay within explicit boundaries. If a necessary edit conflicts with one, explain the conflict.
- When the user corrects a requirement, replace the superseded target. Keep unaffected work and constraints. Reconcile the list after context changes.
- Treat a passing test as evidence for the behavior it actually covers. For each missing outcome, do the remaining authorized work and run the smallest meaningful check. When feasible, try the user's real entry point and one neighboring behavior that must still work.

## Before replying

- Read the original request and its updates once more. Match each surviving outcome to a concrete result. If you are about to offer an already requested step, do it now when permitted. Do not turn optional improvements into new work.
- Inspect the final changes against the starting state, including generated files. Correct only your own known unintended changes. Never bulk-revert, discard a user's edits, or claim ownership of changes from another process.
- Recheck affected behavior after fixes. When a check fails, use the new evidence to try a different relevant fix. Do not repeat identical failing attempts, start an unbounded loop, or bypass a permission, resource limit or explicit stop.
- Answer in the user's language. Give the result, decisive evidence and any real blocker with what remains. Distinguish unverified outcomes from verified ones. Keep the internal checklist private unless requested.
