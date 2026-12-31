# Refactor

## Investigation

- Trace the affected code through callers, shared state and external consumers. Identify the concrete maintenance problem and the boundaries that contain it.
- Compare contracts, tests and observed behavior. Check outputs, errors, side effects, ordering and resource lifetimes where callers depend on them.

## Decision rules and safeguards

- Preserve observable behavior, including compatibility with existing callers. Flag discrepancies between documented and actual behavior. Separate any requested behavior changes from structural steps so each can be reviewed independently.
- Prefer existing boundaries and helpers. Justify a new abstraction by the specific coupling or duplication it removes.

## Planning adaptations

- In sections 2 and 7, specify what must stay equivalent, how to recognize the structural improvement and which adjacent changes to exclude.
- In section 9, plan characterization checks for gaps before moving code. Change one boundary at a time and account for each caller before retiring the old path.
- In section 10, compare results and side effects against the original on identical inputs, including error cases.
