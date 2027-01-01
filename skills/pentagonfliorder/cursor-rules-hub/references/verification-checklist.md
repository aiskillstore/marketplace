# Cursor Rules Hub — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `.mdc` file includes valid YAML frontmatter (`description`, `globs`, `alwaysApply`) with narrow directory-targeted globs.
- [ ] Rule directives specify verifiable invariants, prohibited anti-patterns, canonical relative reference paths, and exact CLI verification commands.
- [ ] Total `alwaysApply: true` footprint stays compact (< 60 lines) with zero conflicting rules across sibling `.mdc` files.

## 2. Runtime & Reliability Verification

- [ ] YAML frontmatter parser validates every `.cursor/rules/*.mdc` file with zero syntax or type errors.
- [ ] Opening a file matched by `globs` activates only the expected scoped rule set without pulling unrelated frontend/mobile rules.
- [ ] Every CLI verification command cited inside the rule executes cleanly in non-interactive CI mode.
