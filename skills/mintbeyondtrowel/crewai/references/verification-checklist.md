# CrewAI — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every production `Agent` sets `allow_delegation=False`, explicit `max_iter`, `max_rpm`, `max_execution_time`, and `verbose=False`.
- [ ] Final or handoff `Task` definitions bind `output_pydantic` models alongside deterministic `guardrail` validators and bounded `guardrail_max_retries`.
- [ ] Multi-tenant crews explicitly set `memory=False` (or tenant-scoped stores) and use `Process.sequential` with explicit `context=[...]` dependencies.

## 2. Runtime & Reliability Verification

- [ ] Unit tests on `validate_audit_report_guardrail` prove contradictory `ready_to_ship=True` + `critical` findings return `(False, feedback)`.
- [ ] Crew kickoff returns a validated `ReleaseAuditReport` instance and logs `token_usage` without stray verbose console output.
- [ ] Oversized changelog excerpts are safely bounded before interpolation into task descriptions.
