# OpenAPI — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Specification header declares `openapi: 3.1.0` and `jsonSchemaDialect` with zero deprecated OpenAPI 3.0 `nullable` keywords.
- [ ] Every operation defines a unique `operationId`, explicit security requirement, and bounded request/response schema references.
- [ ] All request object schemas enforce `additionalProperties: false` and explicit length, pattern, or range constraints.
- [ ] All 4xx and 5xx error responses return `application/problem+json` referencing the shared `ProblemDetails` component.
- [ ] Mutating `POST` operations require the reusable `Idempotency-Key` UUID header parameter from `#/components/parameters`.

## 2. Runtime & Reliability Verification

- [ ] Redocly / Spectral lint exits with zero errors and `oasdiff breaking` reports zero backwards-incompatible removals against main.
- [ ] Bundled specification compiles cleanly through target client/server OpenAPI code generators with zero untyped `any`/`object` fallbacks.
- [ ] Contract test suite validates live 201, 409, and 422 HTTP responses against the published OpenAPI 3.1 schema without drift.
