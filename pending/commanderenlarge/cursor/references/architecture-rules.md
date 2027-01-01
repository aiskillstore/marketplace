# Cursor — Detailed Architecture Guide (Cursor IDE Rules (.cursor/rules/*.mdc) & MCP Governance)

## 1. Glob-Scoped `.mdc` Rules & Strict Context Budgeting

- Split repository rules into focused `.cursor/rules/<domain>.mdc` files under 150 lines each, setting `alwaysApply: false` with narrow `globs` patterns so irrelevant guidance never consumes context tokens.
- Maintain `.cursorignore` to exclude generated bundles (`dist/`, `coverage/`, `.next/`), binary fixtures, and credential files (`.env*`, `*.pem`) from indexing and model retrieval.
- Write every rule as a verifiable invariant (exact CLI command, forbidden API, or concrete schema boundary) rather than vague prose advice.
- Keep global `alwaysApply: true` rules strictly limited to repository-wide build commands, package manager selection, and hard security boundaries.
- Version `.cursor/rules/*.mdc` alongside the code they govern and update them in the same pull request whenever module conventions change.

## 2. Least-Privilege MCP Configuration & Deterministic Verification Gates

- Declare project MCP servers in `.cursor/mcp.json` with pinned package versions, explicit `--allowed-root` workspace confinement, and read-only tool annotations wherever mutation is unnecessary.
- Never embed live API tokens inside committed `.cursor/mcp.json` files; reference local environment variables or OS keychain helpers documented in `.env.example`.
- Require every rule set to specify the exact local verification command (`test`, `typecheck`, `lint`) that agents must execute and confirm green after code edits.
- Audit newly added MCP servers for zero-install-hook hygiene, bounded file-read caps, and symlink-safe path checks before enabling them across a team workspace.
- Pair long-horizon refactoring prompts with explicit file-boundary scopes and small incremental diffs so review and rollback remain atomic.
