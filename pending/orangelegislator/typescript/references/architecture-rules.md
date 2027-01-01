# TypeScript — Detailed Architecture Guide (TypeScript 5.8 / Strict Compiler Flags, Branded Primitives, `satisfies` & Exhaustive Unions)

## 1. Strict Compiler Baselines & Zero Unsafe Casts

- Enable `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, and `verbatimModuleSyntax` in `tsconfig.json` so indexed lookups and optional keys are checked at compile time.
- Replace `any` with `unknown` at all JSON, network, and DOM ingress boundaries, narrowing through explicit runtime guards or schema validators before accessing properties.
- Prefer `satisfies` over broad type annotations on lookup tables so key/value shapes are validated without erasing literal inference.
- Enforce `import type` for type-only imports (`verbatimModuleSyntax: true`) so bundlers and Node strip-types modes emit zero stray runtime imports.
- Treat `// @ts-ignore` and double assertions (`as unknown as T`) as build-blocking review findings unless paired with a tested runtime invariant.

## 2. Nominal Branded Primitives & Exhaustive State Machines

- Wrap domain identifiers (`OrderId`, `TenantId`, `SkuCode`) in `unique symbol` branded types constructed only through validated factory functions so mismatched IDs fail compilation.
- Represent finite domain workflows as discriminated unions plus typed transition tables and end every `switch` with `assertNever(value: never): never`.
- Return structured discriminated `Result<T, E>` values for expected domain rejections instead of throwing untyped exceptions across business logic boundaries.
- Mark DTO arrays and nested record properties `readonly` by default so accidental in-place mutation of shared state fails type-checking immediately.
- Run `tsc --noEmit` in CI across both application code and test files so broken mock contracts never ship silently.
