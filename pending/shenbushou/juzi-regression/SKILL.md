---
name: juzi-regression
description: Check a proposed bug fix against the original tests and an independent counterexample. Use for regression review or a requested repair, especially when every existing test uses the same input size.
---

# Check a fix against a second input

Keep the user's requested scope. A review can finish with a counterexample and does not require an edit.

## Reconstruct the failure

- Read the behavior contract, affected implementation and existing tests. Identify a variable the suite holds constant, such as page size, locale or list length.
- If the user wants prior context and a project memory service is configured, use `memory_recall` for the relevant decision. Check it against the current project before relying on it. Continue without memory when unavailable.
- In a trusted project, run the narrowest relevant test command. Distinguish a test assertion failure from a tool startup error. Record the failing input and exit status. Do not claim a run that produced no output.

## Challenge the candidate

- Change one previously fixed input and predict the result independently of the implementation. For pagination, assign each zero-based row index to page `floor(index / pageSize) + 1`. Check contents and order, including the first empty page.
- A function that always returns four rows may pass a four-row example. Try two records with a page size of one. If the first page contains both, that is a sufficient counterexample.
- When a fix is requested, change only the intended implementation. Keep the baseline tests intact. Run the original checks and the independent case separately so the first failure cannot suppress the second.
- If the example workspace contains the accompanying Node.js exercise, the two commands are `node test.mjs` and `node verify.mjs`. In other projects use their own test runner.

## Hand back evidence

Give the changed paths, a small diff or a precise description, the two outcomes and one input the original tests missed. Mention uncovered cases. Only when the user asks to remember a lesson and memory is configured, store a short non-sensitive finding with `memory_retain`. Exclude credentials, private URLs, customer data and raw logs. Keep the evidence in your reply even if memory is unavailable.
