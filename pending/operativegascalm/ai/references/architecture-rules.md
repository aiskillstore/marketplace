# AI — Detailed Architecture Guide (TypeScript / Provider-Agnostic AI Gateway, Circuit Breaker & Cost Guardrails)

## 1. Tiered Provider Routing, Sliding-Window Circuit Breakers & Bounded Failover

- Abstract inference calls behind a narrow typed `ModelProvider` contract carrying explicit `tier`, `maxOutputTokens`, and `AbortSignal` deadline budgets so upstream services never couple to vendor SDK quirks.
- Track consecutive failures and error ratios per provider inside a sliding-window circuit breaker (`closed` -> `open` -> `half-open`) so degraded endpoints fail over immediately instead of piling up queued sockets.
- Restrict automatic retries strictly to idempotent transient errors (`429`, `502`, `503`, `504`, network reset) using bounded jittered backoff; never retry `400` schema errors or policy rejections.
- Compute deterministic request cache keys from `(modelTier, promptVersion, canonicalInputHash)` for zero-temperature classification/extraction tasks to cut redundant token spend.
- Propagate W3C traceparent headers and internal correlation IDs across every routed hop so fallback chains reconstruct cleanly in distributed traces.

## 2. Per-Tenant Cost Budgets, Prompt Versioning & Deterministic Evaluation Gates

- Enforce hard per-tenant daily/hourly spend ceilings (`maxMicroDollars`) before dispatching requests, rejecting over-budget calls fail-closed with `429` + `Retry-After` rather than letting loops drain credits.
- Version every system prompt template and model configuration tuple in source control alongside golden regression inputs so prompt changes ship through normal PR review and automated eval checks.
- Record per-call provider ID, model tier, prompt version, input/output tokens, estimated cost in micro-dollars, and wall-clock latency as structured telemetry events.
- Redaction middleware must scrub bearer tokens, API keys, and sensitive customer identifiers before storing prompt/completion audit samples.
- Design explicit degradation paths (cached answer, deterministic rule fallback, or queued async job) for every user-facing AI endpoint when all upstream providers open their breakers.
