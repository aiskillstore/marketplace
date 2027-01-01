# Cursor — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `.cursor/rules/*.mdc` file has valid YAML frontmatter, concise length (< 150 lines), and narrow `globs` unless strictly global.
- [ ] `.cursorignore` blocks `.env*`, private keys, build outputs, and large vendor/lock artifacts from indexing.
- [ ] `.cursor/mcp.json` pins server versions, enforces workspace root confinement, and contains zero hardcoded secrets.

## 2. Runtime & Reliability Verification

- [ ] Opening representative files in each domain loads only the matching glob-scoped rules without cross-stack rule conflicts.
- [ ] All verification commands cited inside `.cursor/rules/*.mdc` execute cleanly from a fresh repository checkout.
- [ ] MCP tools invoked from Cursor reject path-traversal attempts outside the workspace root and return structured diagnostics.
