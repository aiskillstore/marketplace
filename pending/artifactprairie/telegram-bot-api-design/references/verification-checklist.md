# Telegram Bot & Mini Apps — Idempotent API Contracts, Pagination & Rate Limits — Verification Checklist

## 1. Architecture & Type Safety Checks

- [ ] Changes conform to `references/architecture-rules.md` with no circular imports or leaked side effects.
- [ ] External inputs, paths, and configuration values are validated at module boundaries.
- [ ] `tsconfig.json` strictness flags (`strict`, `noUncheckedIndexedAccess`) are enabled and verified via `scripts/check-tsconfig.mjs`.

## 2. Automated Testing & Static Analysis

- [ ] Unit tests cover happy paths, boundary conditions, and error modes for all modified `telegram-bot-api-design` code.
- [ ] Linters, formatters, and type checkers pass with zero new warnings or errors.
