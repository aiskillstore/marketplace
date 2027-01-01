# Fastapi Pydantic Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All inbound Pydantic v2 request models enforce `ConfigDict(extra='forbid', frozen=True)` and cross-field `@model_validator` checks.
- [ ] Every route declares an explicit `response_model` DTO and injects infrastructure collaborators through `Annotated[..., Depends(...)]`.
- [ ] Mutating `POST` routes require bounded `Idempotency-Key` headers and map duplicate submissions to HTTP `409`.

## 2. Runtime & Reliability Verification

- [ ] Contract tests verify extra unknown JSON keys and identical source/destination UUIDs return HTTP `422` deterministically.
- [ ] Async integration tests with `dependency_overrides` confirm zero event-loop blocking and clean HTTP `201` / `409` status behavior.
- [ ] OpenAPI schema export succeeds cleanly with strict Pydantic v2 JSON Schema definitions for every request and response model.
