# Telegram Bot & Mini Apps — Idempotent API Contracts, Pagination & Rate Limits — Architecture Rules

## 1. Module Boundaries & Dependency Direction

- **Single Responsibility:** Keep `telegram-bot-api-design` modules focused on one domain concern; extract shared utilities rather than duplicating logic across entry points.
- **Acyclic Dependencies:** Enforce one-way imports from presentation or API layers toward core domain and infrastructure helpers; prohibit circular references.
- **Explicit Contracts:** Define typed inputs, outputs, and error shapes at module boundaries so callers never rely on implicit side effects.

## 2. Reliability, Error Handling & Performance

- **Strict Validation at Boundaries:** Validate external arguments, payloads, and configuration objects before executing state-changing operations.
- **Structured Errors:** Propagate explicit error context rather than swallowing exceptions or returning partial state.
- **Deterministic Teardown:** Close file handles, network clients, and background workers in reverse initialization order on both success and failure paths.
