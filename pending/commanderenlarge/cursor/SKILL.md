---
name: cursor
description: "Production Cursor IDE agent architecture covering glob-scoped .cursor/rules/*.mdc files, .cursorignore context budgeting, read-only MCP tool policies, and deterministic verification loops."
license: MIT
metadata:
  category: "AI Coding IDEs"
  version: "2.4.0"
---

# Cursor

Production Cursor IDE agent architecture covering glob-scoped .cursor/rules/*.mdc files, .cursorignore context budgeting, read-only MCP tool policies, and deterministic verification loops.

## When to Use

Apply this skill when working on tasks involving:

- Authoring modular `.cursor/rules/*.mdc` rules with exact `globs` scoping instead of bloated global prompts
- Configuring `.cursorignore` and `.cursorindexingignore` to eliminate noisy lockfiles, build outputs, and credential files from context
- Wiring least-privilege `.cursor/mcp.json` servers with explicit workspace root confinement and read-only inspection defaults
- Establishing repeatable agent verification workflows so Cursor edits compile, lint, and pass tests before completion

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-cursor.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/cursor/scripts/check-cursor.mjs --json || node .claude/skills/cursor/scripts/check-cursor.mjs --json || node .cursor/skills/cursor/scripts/check-cursor.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/cursor/scripts/check-cursor.mjs`, `.claude/skills/cursor/scripts/check-cursor.mjs`, or `.cursor/skills/cursor/scripts/check-cursor.mjs`.)*

## Architecture & Implementation Rules

### 1. Glob-Scoped `.mdc` Rules & Strict Context Budgeting
- Split repository rules into focused `.cursor/rules/<domain>.mdc` files under 150 lines each, setting `alwaysApply: false` with narrow `globs` patterns so irrelevant guidance never consumes context tokens.
- Maintain `.cursorignore` to exclude generated bundles (`dist/`, `coverage/`, `.next/`), binary fixtures, and credential files (`.env*`, `*.pem`) from indexing and model retrieval.
- Write every rule as a verifiable invariant (exact CLI command, forbidden API, or concrete schema boundary) rather than vague prose advice.

### 2. Least-Privilege MCP Configuration & Deterministic Verification Gates
- Declare project MCP servers in `.cursor/mcp.json` with pinned package versions, explicit `--allowed-root` workspace confinement, and read-only tool annotations wherever mutation is unnecessary.
- Never embed live API tokens inside committed `.cursor/mcp.json` files; reference local environment variables or OS keychain helpers documented in `.env.example`.
- Require every rule set to specify the exact local verification command (`test`, `typecheck`, `lint`) that agents must execute and confirm green after code edits.

### 3. Reference Pattern (`.cursor/rules/service-contracts.mdc`)

```markdown
---
description: "Enforce strict API boundary validation, bounded timeouts, and test verification for backend service modules"
globs:
  - "src/services/**/*.ts"
  - "src/routes/**/*.ts"
alwaysApply: false
---

# Backend Service Contract Rules

## 1. Input Boundaries & Error Semantics
- Validate every inbound HTTP body, query object, and path parameter at the route boundary using a strict schema before invoking domain services.
- Return typed domain result unions (`{ ok: true; data }` | `{ ok: false; code; message }`) from service functions; reserve exceptions strictly for unrecoverable infrastructure faults.
- Never log raw `Authorization` headers, session cookies, or unredacted customer PII.

## 2. Outbound I/O Budgets & Resource Teardown
- Pass an explicit `AbortSignal.timeout(ms)` on every outbound `fetch` or RPC call (default budget <= 8000 ms).
- Inject database pools, clocks, and HTTP clients via constructor or function parameters so unit tests run offline without network access.
- Bound concurrent fan-out work with an explicit concurrency limit (<= 8 in-flight workers).

## 3. MCP & Context Hygiene
- Prefer read-only workspace diagnostic MCP tools for config inspection; never modify files outside the requested module scope.
- Exclude `dist/`, `node_modules/`, and `.env*` from manual context attachments.

## 4. Mandatory Post-Edit Verification
- Run `npm run typecheck` and verify zero TypeScript errors across touched workspaces.
- Run targeted unit tests (`npm test -- src/services/`) covering nominal paths, malformed payloads, and timeout cancellation.
- Confirm `git diff --stat` contains only intended files within `src/services/` and `src/routes/`.
```

## Cursor Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Cursor modules, use the bundled read-only workspace inspector to inspect `.cursor/rules/service-contracts.mdc`, `.cursorignore`, `.cursor/mcp.json`, target `*.mdc` files, and Cursor architectural gates (`validMdcYamlFrontmatter`, `inputBoundaryAndTimeoutRules`, `postEditVerificationCommands`, `noWildcardEverythingAlwaysApplyHygiene`) before modifying files:

```console
node .agents/skills/cursor/scripts/check-cursor.mjs --json
```

*(If loaded from `.cursor/skills/cursor` or `.claude/skills/cursor`, run the corresponding `scripts/check-cursor.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`cursorMdcRulesAndIgnoreReady`, `targetFilesFound`, `validMdcYamlFrontmatter`, `inputBoundaryAndTimeoutRules`, `postEditVerificationCommands`, `noWildcardEverythingAlwaysApplyHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `cursorMdcRulesAndIgnoreReady`, `targetFilesFound`, `validMdcYamlFrontmatter`, `inputBoundaryAndTimeoutRules`, `postEditVerificationCommands`, or `noWildcardEverythingAlwaysApplyHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Cursor manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect existing `.cursor/rules/*.mdc`, `.cursorignore`, and `.cursor/mcp.json` manifests to map context scope and MCP permissions before editing. Run `node .agents/skills/cursor/scripts/check-cursor.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/cursor/scripts/check-cursor.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
