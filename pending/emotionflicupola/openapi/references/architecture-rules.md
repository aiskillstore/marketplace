# OpenAPI — Detailed Architecture Guide (OpenAPI 3.1.0 / JSON Schema 2020-12, RFC 9457 Problem Details & Strict Schemas)

## 1. Strict JSON Schema 2020-12 Typing & Deterministic Codegen Contracts

- Declare `openapi: 3.1.0` with an explicit `jsonSchemaDialect` and use `type: [string, 'null']` instead of OpenAPI 3.0 `nullable: true`.
- Assign a unique, stable camelCase `operationId` to every operation so generated SDK method names never break when paths or tags reorganize.
- Set `additionalProperties: false` on request schemas and define explicit `minLength`, `maxLength`, `minimum`, `maximum`, and `format` constraints for boundary validation.
- Centralize shared parameters (`Idempotency-Key`, cursor `limit`), headers, security schemes, and response envelopes inside `#/components/*` via `$ref`.
- Use `discriminator` paired with `oneOf` for polymorphic payloads so TypeScript, Go, Java, and Rust generators emit tagged unions rather than untyped maps.
- Represent monetary amounts as integer minor units (`int64`) plus ISO 4217 currency code strings rather than IEEE-754 floating-point `number` fields.
- Never embed live credentials, personal emails, or internal private IP addresses inside `servers` or `examples` blocks.

## 2. RFC 9457 Errors, Idempotent Writes & Automated Compatibility Gates

- Model every 4xx and 5xx response using `application/problem+json` referencing a shared `ProblemDetails` schema (`type`, `title`, `status`, `detail`, `instance`).
- Require an `Idempotency-Key` header on every non-idempotent `POST` command that mutates financial, billing, or external side-effect state.
- Document explicit pagination envelopes (`items`, `nextCursor`) with strict `limit` ceilings (`maximum: 100`) instead of unbounded array responses.
- Run `oasdiff breaking` against the default branch specification in CI so removing fields, narrowing enums, or adding required request properties fails merge checks.
- Validate live HTTP integration test traffic against the OpenAPI spec (e.g., Schemathesis or Prism proxy) so server behavior cannot drift from published contracts.
- Version breaking API contract changes explicitly in path or media-type namespaces and mark deprecated operations with `deprecated: true` plus sunset headers.
- Keep multi-file OpenAPI specs bundled into a single deterministic artifact during release builds so downstream codegen runs offline without broken relative `$ref` paths.
