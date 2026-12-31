# Bug fix

## Investigation

- Record expected behavior and its source, the reported symptom, affected versions or environments and known triggers. Distinguish reports from direct observations.
- Look for a minimal reproducer using controlled inputs or plan how to obtain one. Compare a failing case with a passing case and trace where behavior first diverges. Check relevant changes, logs and tests for evidence.

## Decision rules and safeguards

- If the defect remains unreproduced, lead with investigation. State the missing evidence and the next check that could distinguish plausible causes. Keep any proposed fix conditional until evidence supports a cause.
- Prefer a correction at the source of the failure. Separate temporary containment from a durable fix. Assess whether existing data or in-flight work needs separate recovery.

## Planning adaptations

- In sections 2 and 3, define success for the original trigger and a nearby case that already works. Tie the diagnosis to evidence and identify remaining uncertainty.
- In section 9, sequence reproduction or targeted diagnostics, cause confirmation, the regression check and the correction. Identify other paths that share the faulty logic.
- In section 10, show how the check will expose the original failure and pass after correction. For intermittent defects, control the triggering conditions where possible and explain what a clean run can establish.
