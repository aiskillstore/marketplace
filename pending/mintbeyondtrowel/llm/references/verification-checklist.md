# LLM — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Golden evaluation suites cover nominal queries, malformed/adversarial inputs, and abstention boundaries with pinned model snapshots.
- [ ] Every grader checks structured JSON schema validity and citation grounding programmatically rather than relying solely on subjective scoring.
- [ ] CI release thresholds (`min_schema_rate`, `min_label_accuracy`, `min_grounding_rate`, `max_p95_latency_ms`) are explicitly declared and fail closed.

## 2. Runtime & Reliability Verification

- [ ] Injecting ungrounded citation IDs or malformed JSON into the runner causes `evaluate_suite` to return `passed: False` with exact `failed_cases`.
- [ ] Oversized prompts trigger `preflight_context_budget_exceeded` cleanly before invoking the downstream model runner.
- [ ] Latency percentiles (`p50`, `p95`, `p99`) compute deterministically and enforce tail-latency regressions in CI.
