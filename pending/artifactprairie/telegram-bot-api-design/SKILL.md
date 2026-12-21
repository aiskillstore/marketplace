---
name: telegram-bot-api-design
description: "Design cursor-paginated, versioned endpoints with deterministic error envelopes for Telegram Bot & Mini Apps applications."
license: MIT
metadata:
  category: "Bots & Automation"
  version: "2.4.0"
---

# Telegram Bot & Mini Apps — Idempotent API Contracts, Pagination & Rate Limits

Design cursor-paginated, versioned endpoints with deterministic error envelopes for Telegram Bot & Mini Apps applications.

## Activation Triggers

Apply this skill when working on tasks involving:

- `Implementing or troubleshooting idempotent api contracts`
- `Pagination & rate limits in Telegram Bot & Mini Apps (Bots & Automation)`

## Workspace & Compiler Configuration Check

Run the bundled `telegram-bot-api-design` configuration check to compare the project's `tsconfig.json` and module resolution settings against `@tsconfig/strictest` before applying changes:

```bash
node .agents/skills/telegram-bot-api-design/scripts/check-tsconfig.mjs --json
```

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON diagnostics (`tsconfigFound`, `strict`, `moduleResolution`, `complianceRatio`, `recommendations`) |
| `--strict` | Verify strict compiler flags (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| `--schema` | Print resolved workspace `tsconfig.json` and module boundary summary |

## Architecture & Implementation Rules

### 1. Strict Type & Boundary Contracts
- Enforce `strict: true` and `noUncheckedIndexedAccess: true` across workspace `tsconfig.json` files.
- Validate external inputs, payloads, and configuration objects at module boundaries using explicit schema contracts.
- Keep domain logic pure and isolate I/O or framework side effects behind narrow, typed interfaces.

### 2. Deterministic Error Handling & Lifecycles
- Propagate structured, typed error context rather than swallowing exceptions in empty catch blocks.
- Pass `AbortSignal` and explicit timeouts through async pipelines, network calls, and database queries.
- Release file handles, sockets, subscriptions, and workers in reverse initialization order during teardown.

### 3. Reference Pattern (`styles/telegram-bot-api-design.css`)

```css
:root {
  --surface-canvas: oklch(0.125 0.006 265);
  --surface-raised: oklch(0.162 0.008 265);
  --surface-overlay: oklch(0.198 0.010 265);
  --border-hairline: oklch(1 0 0 / 0.08);
  --text-primary: oklch(0.96 0.005 265);
  --radius-inner: 0.5rem;
  --space-pad: 0.375rem;
  --radius-outer: calc(var(--radius-inner) + var(--space-pad));
}
```

## Implementation Workflow

1. Run `node .agents/skills/telegram-bot-api-design/scripts/check-tsconfig.mjs --json` to capture the current workspace compiler baseline.
2. Identify affected modules, public interfaces, and downstream consumers before editing.
3. Implement minimal, composable changes following `references/architecture-rules.md`.
4. Add or update unit and integration tests covering nominal paths, boundary conditions, and error modes.
5. Walk through `references/verification-checklist.md` and re-run the configuration check before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
