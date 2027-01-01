# LLM — Detailed Architecture Guide (Python / LLM Evaluation Harness, Schema Grading & CI Quality Gates)

## 1. Deterministic Golden Evals, Multi-Axis Graders & Groundedness Checks

- Version curated golden test cases (`EvalCase`) covering nominal queries, adversarial prompt-injection inputs, empty/unanswerable abstentions, and boundary context sizes alongside the prompts they test.
- Score machine-readable outputs primarily with deterministic programmatic graders (JSON parse, required keys, enum membership, citation-ID subset validation) before layering LLM-as-judge rubrics.
- Separate evaluation accuracy into orthogonal axes (`schema_valid`, `grounded`, `exact_label`, `latency_ms`) instead of collapsing regressions into a single opaque scalar score.
- Run multi-sample pass@k trials with fixed temperature and pinned model snapshot IDs whenever comparing two prompts so stochastic noise never masks a genuine regression.
- Store full per-case failure artifacts (case ID, expected constraints, actual output digest, token count) in CI JSON reports so engineers can triage regressions rapidly.

## 2. Preflight Context Budgeting, Latency Percentiles & Fail-Closed Release Gates

- Compute conservative context-budget preflights (`prompt_tokens + max_output_tokens <= context_limit`) prior to model invocation so oversized inputs trigger deterministic truncation or chunking instead of hard 400 errors.
- Track p50, p95, and p99 end-to-end latency alongside input/output tokens distributions so verbose prompt drift that doubles tail latency fails release review automatically.
- Enforce fail-closed CI promotion thresholds (`min_schema_rate`, `min_grounding_rate`, `max_p95_latency_ms`) so degraded model swaps or prompt edits cannot merge to main.
- Pin a small fast smoke subset (< 30 cases) on every pull request and execute the full stratified benchmark suite nightly or prior to model version upgrades.
- Exclude synthetic benchmark rows from training/few-shot prompt examples to prevent eval contamination and inflated pass rates.
