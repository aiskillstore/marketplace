# Agent Skills — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Frontmatter `name` matches the directory slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) and `description` is YAML-safe and trigger-rich.
- [ ] `SKILL.md` stays within the 500-line progressive disclosure budget while detailed guides live under `references/`.
- [ ] Every relative link in `SKILL.md` points to a real, non-symlink file confined inside the skill directory.

## 2. Runtime & Reliability Verification

- [ ] Running the package validator emits deterministic JSON with `valid: true`, SHA-256 digest, and zero schema errors.
- [ ] Negative tests confirm out-of-root `../` links, oversized bodies, and mismatched frontmatter slugs fail closed.
- [ ] Packaged docs and scripts pass zero-leak verification with no local paths, tokens, or hidden Unicode code points.
