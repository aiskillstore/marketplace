---
name: agent-skills
description: "Production Agent Skills authoring and packaging patterns covering strict SKILL.md YAML frontmatter, progressive disclosure budgets, symlink-safe references, and deterministic CLI validators."
license: MIT
metadata:
  category: "Agent Ecosystems"
  version: "2.4.0"
---

# Agent Skills

Production Agent Skills authoring and packaging patterns covering strict SKILL.md YAML frontmatter, progressive disclosure budgets, symlink-safe references, and deterministic CLI validators.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-agent-skills.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/agent-skills/scripts/check-agent-skills.mjs --json || node "$HOME/.agents/skills/agent-skills/scripts/check-agent-skills.mjs" --json || node "%USERPROFILE%/.agents/skills/agent-skills/scripts/check-agent-skills.mjs" --json || node .claude/skills/agent-skills/scripts/check-agent-skills.mjs --json || node .cursor/skills/agent-skills/scripts/check-agent-skills.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/agent-skills/scripts/check-agent-skills.mjs`, `.claude/skills/agent-skills/scripts/check-agent-skills.mjs`, `.cursor/skills/agent-skills/scripts/check-agent-skills.mjs` and global `-g` installs at `~/.agents/skills/agent-skills/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Authoring portable `SKILL.md` packages compatible across coding-agent ecosystems and skill registries
- Enforcing progressive disclosure budgets so metadata loads cheaply while deep references stay on disk
- Building deterministic skill validators that check kebab-case slugs, YAML 1.2 frontmatter, and link confinement
- Auditing bundled helper scripts and reference files for zero hidden Unicode, zero credential leaks, and offline execution

## Architecture & Implementation Rules

### 1. Canonical `SKILL.md` Frontmatter & Progressive Disclosure Architecture
- Match the `name` scalar in `SKILL.md` YAML frontmatter verbatim to the parent directory slug using strict lowercase kebab-case (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, <= 64 chars) so skill discovery indexes resolve without ambiguity.
- Keep `SKILL.md` body under 500 lines and concentrate dense architecture tables, verification checklists, and domain templates inside `references/` files loaded only when triggered.
- Write action-oriented `description` scalars naming both the target capability and explicit trigger phrases so agent routers achieve high recall without loading full instructions eagerly.

### 2. Confined References, Zero-Dependency Scripts & Supply-Chain Hygiene
- Verify every relative Markdown link in `SKILL.md` resolves via `path.resolve` strictly inside the skill root directory, rejecting `..` traversal, symlinks escaping the package, and broken local targets.
- Ship companion helper scripts under `scripts/` using zero external runtime dependencies (Node.js ESM stdlib or Python stdlib) with `--json` output, bounded file-read caps, and explicit exit codes.
- Strip zero-width/bidi Unicode characters, local filesystem paths, hardcoded tokens, and ephemeral preview URLs from every packaged file in a pre-publish CI gate.

### 3. Reference Pattern (`scripts/validate-skill-package.mjs`)

```javascript
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MARKDOWN_LINK_RE = /\[[^\]]+\]\((\.\.?\/[^)#]+|(?:references|scripts)\/[^)#]+)\)/g;
const MAX_SKILL_LINES = 500;
const MAX_SKILL_BYTES = 262_144;
const MAX_DESCRIPTION_CHARS = 1024;

function parseFrontmatter(markdown) {
  if (!markdown.startsWith('---\n')) throw new Error('SKILL.md must begin with a YAML frontmatter delimiter');
  const closingIndex = markdown.indexOf('\n---\n', 4);
  if (closingIndex === -1) throw new Error('SKILL.md is missing its closing frontmatter delimiter');
  const fields = {};
  for (const rawLine of markdown.slice(4, closingIndex).split('\n')) {
    if (!rawLine.trim() || rawLine.startsWith('  ')) continue;
    const colon = rawLine.indexOf(':');
    if (colon <= 0) throw new Error(`Malformed frontmatter line: ${rawLine}`);
    const key = rawLine.slice(0, colon).trim();
    const rawVal = rawLine.slice(colon + 1).trim();
    if (rawVal) fields[key] = rawVal.startsWith('"') ? JSON.parse(rawVal) : rawVal;
  }
  return { fields, body: markdown.slice(closingIndex + 5) };
}

export async function validateSkillPackage(skillDir) {
  const canonicalRoot = await realpath(path.resolve(skillDir));
  const dirSlug = path.basename(canonicalRoot);
  const errors = [];
  if (!SLUG_PATTERN.test(dirSlug) || dirSlug.length > 64) {
    errors.push(`Directory slug '${dirSlug}' violates kebab-case specification`);
  }

  const skillPath = path.join(canonicalRoot, 'SKILL.md');
  const stat = await lstat(skillPath);
  if (!stat.isFile() || stat.size > MAX_SKILL_BYTES) {
    throw new Error(`SKILL.md exceeds byte cap (${stat.size} > ${MAX_SKILL_BYTES})`);
  }
  const normalized = (await readFile(skillPath, 'utf8')).replace(/\r\n/g, '\n');
  const lineCount = normalized.split('\n').length;
  if (lineCount > MAX_SKILL_LINES) {
    errors.push(`SKILL.md exceeds progressive disclosure budget (${lineCount} > ${MAX_SKILL_LINES} lines)`);
  }

  const { fields, body } = parseFrontmatter(normalized);
  if (fields.name !== dirSlug) errors.push(`Frontmatter name '${fields.name}' does not match directory '${dirSlug}'`);
  if (typeof fields.description !== 'string' || fields.description.length < 20 || fields.description.length > MAX_DESCRIPTION_CHARS) {
    errors.push('Frontmatter description must be 20..1024 characters');
  }

  const verifiedLinks = [];
  for (const match of body.matchAll(MARKDOWN_LINK_RE)) {
    const relTarget = match[1];
    const resolved = path.resolve(canonicalRoot, relTarget);
    if (!resolved.startsWith(canonicalRoot + path.sep)) {
      errors.push(`Link target escapes skill root: ${relTarget}`);
      continue;
    }
    const targetStat = await lstat(resolved).catch(() => null);
    if (!targetStat || targetStat.isSymbolicLink() || !targetStat.isFile() || targetStat.size > MAX_SKILL_BYTES) {
      errors.push(`Reference link is missing, oversized, or not a regular file: ${relTarget}`);
      continue;
    }
    verifiedLinks.push(relTarget);
  }

  const digest = createHash('sha256').update(normalized, 'utf8').digest('hex');
  return { slug: dirSlug, valid: errors.length === 0, lineCount, verifiedLinks, sha256: `sha256:${digest}`, errors };
}
```

## Agent Skills Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Agent Skills modules, use the bundled read-only workspace inspector to inspect `package.json`, `SKILL.md`, target `*.mjs, *.js, *.ts` files, and Agent Skills architectural gates (`slugAndFrontmatterValidation`, `progressiveDisclosureLineBudget`, `confinedNonSymlinkReferenceLinks`, `noUnboundedSkillLinesOrSymlinkFollowHygiene`) before modifying files:

```console
node .agents/skills/agent-skills/scripts/check-agent-skills.mjs --json
```

*(If loaded from `.cursor/skills/agent-skills` or `.claude/skills/agent-skills`, run the corresponding `scripts/check-agent-skills.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`agentSkillPackageManifestReady`, `targetFilesFound`, `slugAndFrontmatterValidation`, `progressiveDisclosureLineBudget`, `confinedNonSymlinkReferenceLinks`, `noUnboundedSkillLinesOrSymlinkFollowHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `agentSkillPackageManifestReady`, `targetFilesFound`, `slugAndFrontmatterValidation`, `progressiveDisclosureLineBudget`, `confinedNonSymlinkReferenceLinks`, or `noUnboundedSkillLinesOrSymlinkFollowHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Agent Skills manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `SKILL.md` frontmatter, line budget, `references/` link targets, and companion script boundaries before editing. Run `node .agents/skills/agent-skills/scripts/check-agent-skills.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/agent-skills/scripts/check-agent-skills.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
