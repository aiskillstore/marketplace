# Agent Skills — Detailed Architecture Guide (Node.js ESM / Agent Skills Specification (SKILL.md & Progressive Disclosure))

## 1. Canonical `SKILL.md` Frontmatter & Progressive Disclosure Architecture

- Match the `name` scalar in `SKILL.md` YAML frontmatter verbatim to the parent directory slug using strict lowercase kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, <= 64 chars) so skill discovery indexes resolve without ambiguity.
- Keep `SKILL.md` body under 500 lines and concentrate dense architecture tables, verification checklists, and domain templates inside `references/` files loaded only when triggered.
- Write action-oriented `description` scalars naming both the target capability and explicit trigger phrases so agent routers achieve high recall without loading full instructions eagerly.
- Quote YAML frontmatter strings safely (avoiding bare colons, unescaped quotes, or multiline flow scalars) and validate every manifest with a fail-closed parser before publishing.
- Separate immutable reference material (`references/`), deterministic verification CLIs (`scripts/`), and static templates (`assets/`) into predictable subdirectories with LF line endings.

## 2. Confined References, Zero-Dependency Scripts & Supply-Chain Hygiene

- Verify every relative Markdown link in `SKILL.md` resolves via `path.resolve` strictly inside the skill root directory, rejecting `..` traversal, symlinks escaping the package, and broken local targets.
- Ship companion helper scripts under `scripts/` using zero external runtime dependencies (Node.js ESM stdlib or Python stdlib) with `--json` output, bounded file-read caps, and explicit exit codes.
- Strip zero-width/bidi Unicode characters, local filesystem paths, hardcoded tokens, and ephemeral preview URLs from every packaged file in a pre-publish CI gate.
- Pin deterministic metadata fields (`license`, `metadata.category`, `metadata.version`) and emit a reproducible SHA-256 content manifest for registry release verification.
- Include a negative self-test proving the validator rejects malformed slugs, oversized `SKILL.md` bodies, and out-of-root symlinks before tagging a release.
