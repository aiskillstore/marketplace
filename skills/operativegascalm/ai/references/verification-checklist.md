# AI — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Each model tier defines ordered primary and fallback providers with explicit `maxOutputTokens` and timeout budgets.
- [ ] Per-tenant spend caps (`tenantBudgetMicroDollars`) and circuit-breaker thresholds are configurable via validated runtime config.
- [ ] Prompt templates carry explicit semantic version identifiers and deterministic cache-key hashing rules.

## 2. Runtime & Reliability Verification

- [ ] Injecting consecutive primary provider failures opens its circuit breaker and routes traffic to the fallback tier within SLA.
- [ ] Exhausting a tenant's spend quota throws `BudgetExceededError` before dispatching any upstream network request.
- [ ] Identical deterministic requests hit the bounded response cache and emit structured cost/latency telemetry.
