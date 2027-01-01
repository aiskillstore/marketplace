# LangGraph — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Graph state uses explicit `TypedDict` fields with serializable primitives and `Annotated[..., operator.add]` reducers for append logs.
- [ ] Every cyclic conditional router enforces both a domain `max_iterations` stop condition and a finite `recursion_limit`.
- [ ] Side-effect execution nodes sit strictly downstream of `interrupt()` approval gates and never duplicate mutations on resume replay.

## 2. Runtime & Reliability Verification

- [ ] Invoking the compiled graph pauses cleanly at `approval_gate` and exposes pending interrupt payload via `graph.get_state(config)`.
- [ ] Resuming with `Command(resume={'approved': False})` routes directly to `END` without touching `execute_rollout`.
- [ ] Resuming with `Command(resume={'approved': True})` runs `execute_rollout` once and appends complete `audit_log` entries.
