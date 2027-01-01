# Fastapi Pydantic Kit — Detailed Architecture Guide (Python / fastapi APIRouter, Pydantic v2 Strict Models, DI & RFC 9457 Errors)

## 1. Strict Pydantic v2 Contracts & Boundary Validation

- Configure every inbound request schema with `model_config = ConfigDict(extra='forbid', frozen=True, str_strip_whitespace=True)` so unexpected fields fail fast with HTTP 422 instead of silently passing through.
- Express cross-field invariants (distinct source/destination IDs, bounded monetary decimals, valid date ranges) inside `@model_validator(mode='after')` so domain services only receive valid value objects.
- Declare explicit `response_model` DTOs on every `APIRouter` route so internal ORM attributes, audit columns, or credential hashes can never leak into serialized JSON responses.
- Prefer `Decimal` with explicit `max_digits` and `decimal_places` constraints or integer minor units (`gt=0`, `le=10_000_000`) over Python `float` for monetary schemas.
- Use `TypeAdapter` for hot-path batch deserialization and keep Pydantic v2 validation in Rust-backed core types rather than slow custom Python loops.

## 2. Async Event-Loop Hygiene, Dependency Injection & Lifespan Cleanup

- Inject database sessions, auth principals, and repository clients via `Annotated[..., Depends(...)]` so routes remain trivially testable with `dependency_overrides` and zero module-level connection globals.
- Never invoke blocking network or disk I/O (`requests`, synchronous SQL drivers) inside `async def` route handlers; use native async drivers or offload bounded work explicitly.
- Manage shared HTTP connection pools and database engines inside an async lifespan context manager so startup verifies readiness and shutdown drains pools cleanly.
- Validate `Idempotency-Key` header length and character set at the router boundary and map duplicate conflicts to explicit HTTP `409 Conflict` responses.
- Pin `uvicorn` worker timeouts, request body limits, and OpenAPI schema generation checks in CI to catch breaking contract changes before release.
