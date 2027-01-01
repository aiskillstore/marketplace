# Cursor Rules Hub — Detailed Architecture Guide (Cursor MDC / Glob-Scoped Agent Rules, Monorepo Boundaries & Verification Contracts)

## 1. Tight Glob Scoping, Context Economy & Precedence Hygiene

- Reserve `alwaysApply: true` strictly for compact workspace-wide invariants (under 60 lines); scope domain rules to narrow file globs (`apps/api/**/*.ts`, `packages/db/migrations/**/*.sql`) so agents only load relevant context.
- Write every rule `description` as an explicit activation trigger naming the exact framework, directory, and task so agent-requested rule discovery selects the right `.mdc` deterministically.
- Eliminate contradictory directives across overlapping globs by assigning single-owner rule files per architectural boundary (API contracts, database migrations, UI components, tests).
- Keep each `.mdc` file focused below 150 lines with scannable bullet directives and short Do/Do-Not contrast pairs instead of multi-paragraph essays.
- Version `.cursor/rules/*.mdc` in git alongside code changes so PR reviewers update agent rules whenever conventions or library versions evolve.

## 2. Verifiable Invariants & Concrete Post-Edit Command Gates

- Express rules as checkable engineering constraints (exact imports, strict error types, timeout ceilings, parameterized SQL) rather than subjective adjectives like 'write clean code'.
- Include a concise `Verification` section listing exact non-interactive CLI commands (typecheck, linter, focused unit test) the agent must run after modifying matching files.
- Reference canonical repository template files by relative path instead of pasting stale 300-line boilerplate snippets directly into `.mdc` rules.
- Avoid hardcoding machine-local absolute paths, personal usernames, or preview hostnames inside shared `.cursor/rules/*.mdc` files.
- Run a CI lint check verifying every `.mdc` frontmatter block parses cleanly with valid `description`, `globs`, and boolean `alwaysApply` fields.
