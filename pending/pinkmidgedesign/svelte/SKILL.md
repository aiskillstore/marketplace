---
name: svelte
description: "Production Svelte 5 component architecture using explicit runes (`$props`, `$state`, `$derived`, `$effect`), typed `Snippet` composition, keyed `{#each}` blocks, and accessible keyboard interactions."
license: MIT
metadata:
  category: "Frontend Frameworks"
  version: "2.4.0"
---

# Svelte

Production Svelte 5 component architecture using explicit runes (`$props`, `$state`, `$derived`, `$effect`), typed `Snippet` composition, keyed `{#each}` blocks, and accessible keyboard interactions.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-svelte.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/svelte/scripts/check-svelte.mjs --json || node "$HOME/.agents/skills/svelte/scripts/check-svelte.mjs" --json || node "%USERPROFILE%/.agents/skills/svelte/scripts/check-svelte.mjs" --json || node .claude/skills/svelte/scripts/check-svelte.mjs --json || node .cursor/skills/svelte/scripts/check-svelte.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/svelte/scripts/check-svelte.mjs`, `.claude/skills/svelte/scripts/check-svelte.mjs`, `.cursor/skills/svelte/scripts/check-svelte.mjs` and global `-g` installs at `~/.agents/skills/svelte/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Building Svelte 5 components with `$props()`, `$state()`, `$derived.by()`, and cleanup-safe `$effect()` runes
- Replacing legacy slots and `$:` reactive statements with typed `Snippet` props and fine-grained runes
- Implementing keyboard-navigable menus, command palettes, and comboboxes with ARIA `aria-activedescendant`
- Running `svelte-check` type diagnostics and strict TypeScript verification across `.svelte` and `.svelte.ts` modules

## Architecture & Implementation Rules

### 1. Explicit Svelte 5 Runes & Pure Derived State
- Author all new components in Svelte 5 runes mode: destructure typed props via `let { ... }: Props = $props()`, hold local state in `$state()`, and compute derived projections strictly with `$derived` / `$derived.by`.
- Reserve `$effect()` strictly for synchronizing with external browser systems (DOM focus, canvas, `window` listeners) and always return a cleanup teardown function—never use `$effect` to mirror state.
- Use typed `Snippet` props rendered with `{@render ...}` instead of deprecated `<slot>` patterns for type-safe component composition.

### 2. Keyed Iteration, Accessible Widgets & Compile-Time Verification
- Always supply an explicit identity key in `{#each items as item (item.id)}` loops so DOM nodes and focus states remain stable across filtering and reordering.
- Implement complete keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`) and ARIA roles (`listbox`, `option`, `aria-activedescendant`) on custom interactive controls.
- Enforce `svelte-check --threshold error` in CI so template type errors and Svelte a11y compiler warnings fail builds immediately.

### 3. Reference Pattern (`src/lib/components/CommandPalette.svelte`)

```svelte
<script lang="ts">
  import type { Snippet } from "svelte";

  export interface CommandItem {
    readonly id: string;
    readonly label: string;
    readonly group: string;
  }

  interface Props {
    readonly commands: readonly CommandItem[];
    readonly onSelect: (command: CommandItem) => void;
    readonly empty?: Snippet;
  }

  let { commands, onSelect, empty }: Props = $props();
  let query = $state("");
  let activeIndex = $state(0);

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((cmd) => cmd.label.toLowerCase().includes(q)) : commands;
  });

  const activeCommand = $derived(filtered[activeIndex] ?? null);

  $effect(() => {
    if (activeIndex >= filtered.length) {
      activeIndex = 0;
    }
  });

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === "ArrowDown" && filtered.length > 0) {
      event.preventDefault();
      activeIndex = (activeIndex + 1) % filtered.length;
    } else if (event.key === "ArrowUp" && filtered.length > 0) {
      event.preventDefault();
      activeIndex = (activeIndex - 1 + filtered.length) % filtered.length;
    } else if (event.key === "Enter" && activeCommand) {
      event.preventDefault();
      onSelect(activeCommand);
    }
  }
</script>

<div class="palette">
  <input
    type="search"
    bind:value={query}
    onkeydown={handleKeydown}
    role="combobox"
    aria-expanded="true"
    aria-controls="command-listbox"
    aria-activedescendant={activeCommand ? `cmd-${activeCommand.id}` : undefined}
    placeholder="Search commands"
  />
  {#if filtered.length === 0}
    {#if empty}{@render empty()}{:else}<p role="status">No matching commands</p>{/if}
  {:else}
    <ul id="command-listbox" role="listbox">
      {#each filtered as cmd, idx (cmd.id)}
        <li id={`cmd-${cmd.id}`} role="option" aria-selected={idx === activeIndex}>
          <button type="button" onclick={() => onSelect(cmd)}>{cmd.label} ({cmd.group})</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
```

## Svelte Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Svelte modules, use the bundled read-only workspace inspector to inspect `svelte.config.js`, `package.json`, `tsconfig.json`, target `*.svelte` files, and Svelte architectural gates (`svelte5RunesPropsStateDerivedEffect`, `keyedEachAndSnippetRender`, `accessibleComboboxAndListboxAria`, `noLegacySvelte4ExportLetOrDollarLabelHygiene`) before modifying files:

```console
node .agents/skills/svelte/scripts/check-svelte.mjs --json
```

*(If loaded from `.cursor/skills/svelte` or `.claude/skills/svelte`, run the corresponding `scripts/check-svelte.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`svelte5RunesConfigReady`, `targetFilesFound`, `svelte5RunesPropsStateDerivedEffect`, `keyedEachAndSnippetRender`, `accessibleComboboxAndListboxAria`, `noLegacySvelte4ExportLetOrDollarLabelHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `svelte5RunesConfigReady`, `targetFilesFound`, `svelte5RunesPropsStateDerivedEffect`, `keyedEachAndSnippetRender`, `accessibleComboboxAndListboxAria`, or `noLegacySvelte4ExportLetOrDollarLabelHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Svelte manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Svelte 5 rune boundaries, keyed `{#each}` templates, `Snippet` contracts, and `svelte-check` compiler diagnostics before editing components. Run `node .agents/skills/svelte/scripts/check-svelte.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/svelte/scripts/check-svelte.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
