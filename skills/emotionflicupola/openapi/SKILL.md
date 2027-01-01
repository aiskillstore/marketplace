---
name: openapi
description: "Contract-first OpenAPI 3.1.0 API specification engineering with JSON Schema 2020-12 typing, RFC 9457 Problem Details error models, idempotent write headers, and breaking-change lint gates."
license: MIT
metadata:
  category: "API Specifications & Contracts"
  version: "2.4.0"
---

# OpenAPI

Contract-first OpenAPI 3.1.0 API specification engineering with JSON Schema 2020-12 typing, RFC 9457 Problem Details error models, idempotent write headers, and breaking-change lint gates.

## When to Use

Apply this skill when working on tasks involving:

- Authoring contract-first OpenAPI 3.1.0 YAML specifications for typed client and server SDK generation
- Modeling standardized `application/problem+json` (RFC 9457) error envelopes across all 4xx and 5xx responses
- Defining strict request/response schemas with `additionalProperties: false`, explicit `required` fields, and `oneOf` discriminators
- Specifying reusable `Idempotency-Key` headers, cursor pagination parameters, and Bearer security schemes in `components`
- Automating Spectral / Redocly OpenAPI linting and `oasdiff` breaking-change gates in pull request CI
- Migrating legacy OpenAPI 3.0 `nullable: true` schemas cleanly to JSON Schema 2020-12 type arrays in OpenAPI 3.1

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-openapi.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/openapi/scripts/check-openapi.mjs --json || node .claude/skills/openapi/scripts/check-openapi.mjs --json || node .cursor/skills/openapi/scripts/check-openapi.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/openapi/scripts/check-openapi.mjs`, `.claude/skills/openapi/scripts/check-openapi.mjs`, or `.cursor/skills/openapi/scripts/check-openapi.mjs`.)*

## Architecture & Implementation Rules

### 1. Strict JSON Schema 2020-12 Typing & Deterministic Codegen Contracts
- Declare `openapi: 3.1.0` with an explicit `jsonSchemaDialect` and use `type: [string, 'null']` instead of OpenAPI 3.0 `nullable: true`.
- Assign a unique, stable camelCase `operationId` to every operation so generated SDK method names never break when paths or tags reorganize.
- Set `additionalProperties: false` on request schemas and define explicit `minLength`, `maxLength`, `minimum`, `maximum`, and `format` constraints for boundary validation.
- Centralize shared parameters (`Idempotency-Key`, cursor `limit`), headers, security schemes, and response envelopes inside `#/components/*` via `$ref`.

### 2. RFC 9457 Errors, Idempotent Writes & Automated Compatibility Gates
- Model every 4xx and 5xx response using `application/problem+json` referencing a shared `ProblemDetails` schema (`type`, `title`, `status`, `detail`, `instance`).
- Require an `Idempotency-Key` header on every non-idempotent `POST` command that mutates financial, billing, or external side-effect state.
- Document explicit pagination envelopes (`items`, `nextCursor`) with strict `limit` ceilings (`maximum: 100`) instead of unbounded array responses.
- Run `oasdiff breaking` against the default branch specification in CI so removing fields, narrowing enums, or adding required request properties fails merge checks.

### 3. Reference Pattern (`specs/payments-openapi-3.1.yaml`)

```yaml
openapi: 3.1.0
info:
  title: Ledger Payouts API
  version: 2.1.0
  summary: Contract-first payout creation and cursor-paginated listing API.
servers:
  - url: /v2
security:
  - bearerAuth: []
paths:
  /payouts:
    post:
      operationId: createPayout
      summary: Create an idempotent payout
      parameters:
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json: { schema: { $ref: '#/components/schemas/CreatePayoutRequest' } }
      responses:
        '201':
          description: Payout accepted and persisted
          content:
            application/json: { schema: { $ref: '#/components/schemas/PayoutResource' } }
        '409': { $ref: '#/components/responses/ProblemError' }
        '422': { $ref: '#/components/responses/ProblemError' }
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer, bearerFormat: JWT }
  parameters:
    IdempotencyKey:
      name: Idempotency-Key
      in: header
      required: true
      schema: { type: string, format: uuid }
  responses:
    ProblemError:
      description: RFC 9457 structured error envelope
      content:
        application/problem+json: { schema: { $ref: '#/components/schemas/ProblemDetails' } }
  schemas:
    CreatePayoutRequest:
      type: object
      additionalProperties: false
      required: [accountId, amountMinor, currency]
      properties:
        accountId: { type: string, minLength: 6, maxLength: 64 }
        amountMinor: { type: integer, format: int64, minimum: 1 }
        currency: { type: string, pattern: '^[A-Z]{3}$' }
        memo: { type: [string, 'null'], maxLength: 140 }
    PayoutResource:
      type: object
      additionalProperties: false
      required: [id, status, amountMinor, currency, createdAt]
      properties:
        id: { type: string, format: uuid }
        status: { type: string, enum: [pending, settled, failed] }
        amountMinor: { type: integer, format: int64, minimum: 1 }
        currency: { type: string, pattern: '^[A-Z]{3}$' }
        createdAt: { type: string, format: date-time }
    ProblemDetails:
      type: object
      required: [type, title, status]
      properties:
        type: { type: string, format: uri-reference }
        title: { type: string }
        status: { type: integer, minimum: 400, maximum: 599 }
        detail: { type: string }
```

## OpenAPI Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing OpenAPI modules, use the bundled read-only workspace inspector to inspect `specs/payments-openapi-3.1.yaml`, `openapi.yaml`, `package.json`, target `*.yaml, *.yml` files, and OpenAPI architectural gates (`openapi31HeaderAndIdempotencyKeyParam`, `rfc9457ProblemDetailsErrorResponses`, `strictAdditionalPropertiesFalseAndJsonSchemaNullUnion`, `noDeprecatedOpenApi30NullableKeywordHygiene`) before modifying files:

```console
node .agents/skills/openapi/scripts/check-openapi.mjs --json
```

*(If loaded from `.cursor/skills/openapi` or `.claude/skills/openapi`, run the corresponding `scripts/check-openapi.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`openapi31SpecYamlReady`, `targetFilesFound`, `openapi31HeaderAndIdempotencyKeyParam`, `rfc9457ProblemDetailsErrorResponses`, `strictAdditionalPropertiesFalseAndJsonSchemaNullUnion`, `noDeprecatedOpenApi30NullableKeywordHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `openapi31SpecYamlReady`, `targetFilesFound`, `openapi31HeaderAndIdempotencyKeyParam`, `rfc9457ProblemDetailsErrorResponses`, `strictAdditionalPropertiesFalseAndJsonSchemaNullUnion`, or `noDeprecatedOpenApi30NullableKeywordHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved OpenAPI manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect existing OpenAPI specification root files, Spectral/Redocly rulesets, and SDK codegen targets before altering schemas or endpoints. Run `node .agents/skills/openapi/scripts/check-openapi.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/openapi/scripts/check-openapi.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
