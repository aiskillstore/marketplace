# TypeScript — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `tsconfig.json` enables `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `verbatimModuleSyntax`.
- [ ] Public domain boundaries reject `any` and narrow external payloads via validated constructors or schema parsers.
- [ ] Finite state switches call an exhaustive `assertNever` guard and configuration maps validate via `satisfies`.

## 2. Runtime & Reliability Verification

- [ ] `tsc --noEmit` completes with zero errors across both source and test workspaces.
- [ ] Invalid ID formats and disallowed status transitions return typed error `Result` branches instead of corrupting records.
- [ ] Adding a new union variant immediately surfaces compile-time errors at every non-exhaustive handler.
