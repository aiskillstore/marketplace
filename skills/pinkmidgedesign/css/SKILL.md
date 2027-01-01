---
name: css
description: "Production modern CSS architecture using explicit `@layer` cascade ordering, semantic OKLCH design tokens, `@container` responsive components, logical spacing properties, and reduced-motion accessibility guards."
license: MIT
metadata:
  category: "Core Web Languages"
  version: "2.4.0"
---

# CSS

Production modern CSS architecture using explicit `@layer` cascade ordering, semantic OKLCH design tokens, `@container` responsive components, logical spacing properties, and reduced-motion accessibility guards.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-css.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/css/scripts/check-css.mjs --json || node "$HOME/.agents/skills/css/scripts/check-css.mjs" --json || node "%USERPROFILE%/.agents/skills/css/scripts/check-css.mjs" --json || node .claude/skills/css/scripts/check-css.mjs --json || node .cursor/skills/css/scripts/check-css.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/css/scripts/check-css.mjs`, `.claude/skills/css/scripts/check-css.mjs`, `.cursor/skills/css/scripts/check-css.mjs` and global `-g` installs at `~/.agents/skills/css/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Structuring scalable stylesheets with `@layer reset, tokens, layout, components, utilities` to eliminate specificity wars
- Authoring perceptually uniform light/dark design tokens using `oklch()`, `color-mix(in oklch, ...)`, and `light-dark()`
- Building self-contained responsive widgets with CSS `@container` size queries and `:has()` state styling
- Enforcing logical CSS properties (`inline-size`, `padding-block`), `:focus-visible` outlines, and `prefers-reduced-motion`

## Architecture & Implementation Rules

### 1. Deterministic Cascade Layers & Semantic Design Tokens
- Declare a top-level `@layer reset, tokens, layout, components, utilities;` order once at stylesheet entry so override precedence is governed by architecture rather than `!important` escalation.
- Define surface, text, border, and accent palettes through semantic custom properties in `oklch()` / `color-mix(in oklch, ...)` so dark mode and high-contrast themes swap cleanly via tokens.
- Keep selector specificity flat (single class or `:where()` defaults) and avoid deep descendant chains coupled to transient DOM nesting.

### 2. Container-Driven Layout, Logical Properties & Accessible Motion
- Scope reusable card and sidebar layouts to `@container` queries (`container-type: inline-size`) instead of viewport media queries so components adapt to any grid slot.
- Write spacing, sizing, and borders with CSS logical properties (`inline-size`, `padding-block`, `margin-inline`, `border-inline-start`) for effortless LTR/RTL internationalization.
- Animate strictly compositor-friendly properties (`transform`, `opacity`), provide crisp `:focus-visible` rings, and neutralize transitions under `@media (prefers-reduced-motion: reduce)`.

### 3. Reference Pattern (`src/styles/design-system.css`)

```css
@layer reset, tokens, layout, components, utilities;

@layer tokens {
  :root {
    color-scheme: light dark;
    --surface-page: light-dark(oklch(0.98 0.005 250), oklch(0.16 0.015 255));
    --surface-card: light-dark(oklch(1 0 0), oklch(0.21 0.018 255));
    --ink-primary: light-dark(oklch(0.22 0.02 255), oklch(0.94 0.01 250));
    --accent-brand: oklch(0.58 0.19 255);
    --border-subtle: color-mix(in oklch, var(--ink-primary) 14%, transparent);
    --space-sm: 0.75rem;
    --space-md: 1.25rem;
    --radius-md: 0.75rem;
  }
}

@layer reset {
  *, *::before, *::after { box-sizing: border-box; }
  body {
    margin: 0;
    background-color: var(--surface-page);
    color: var(--ink-primary);
    font-family: system-ui, -apple-system, sans-serif;
  }
}

@layer components {
  .metric-card-host {
    container: metric-card / inline-size;
  }

  .metric-card {
    display: grid;
    gap: var(--space-sm);
    padding-block: var(--space-md);
    padding-inline: var(--space-md);
    background-color: var(--surface-card);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    transition: transform 160ms ease, border-color 160ms ease;
  }

  .metric-card:has(.metric-card__action:focus-visible) {
    border-color: var(--accent-brand);
    outline: 2px solid color-mix(in oklch, var(--accent-brand) 65%, transparent);
    outline-offset: 2px;
  }

  @container metric-card (inline-size >= 28rem) {
    .metric-card {
      grid-template-columns: 1fr auto;
      align-items: center;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .metric-card {
    transition: none;
  }
}
```

## CSS Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing CSS modules, use the bundled read-only workspace inspector to inspect `src/styles/design-system.css`, `styles/globals.css`, `package.json`, target `*.css` files, and CSS architectural gates (`upfrontCascadeLayerOrder`, `lightDarkOklchAndColorMixTokens`, `containerQueriesLogicalPropsAndReducedMotion`, `noImportantHacksInComponentCssHygiene`) before modifying files:

```console
node .agents/skills/css/scripts/check-css.mjs --json
```

*(If loaded from `.cursor/skills/css` or `.claude/skills/css`, run the corresponding `scripts/check-css.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`modernCssStylesheetReady`, `targetFilesFound`, `upfrontCascadeLayerOrder`, `lightDarkOklchAndColorMixTokens`, `containerQueriesLogicalPropsAndReducedMotion`, `noImportantHacksInComponentCssHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `modernCssStylesheetReady`, `targetFilesFound`, `upfrontCascadeLayerOrder`, `lightDarkOklchAndColorMixTokens`, `containerQueriesLogicalPropsAndReducedMotion`, or `noImportantHacksInComponentCssHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved CSS manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect cascade layer ordering, semantic color/spacing tokens, container query boundaries, and reduced-motion rules before editing stylesheets. Run `node .agents/skills/css/scripts/check-css.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/css/scripts/check-css.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
