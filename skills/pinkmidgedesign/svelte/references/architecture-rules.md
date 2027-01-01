# Svelte — Detailed Architecture Guide (Svelte 5 / Runes (`$state`, `$derived`, `$effect`, `$props`), Typed Snippets & ARIA Controls)

## 1. Explicit Svelte 5 Runes & Pure Derived State

- Author all new components in Svelte 5 runes mode: destructure typed props via `let { ... }: Props = $props()`, hold local state in `$state()`, and compute derived projections strictly with `$derived` / `$derived.by`.
- Reserve `$effect()` strictly for synchronizing with external browser systems (DOM focus, canvas, `window` listeners) and always return a cleanup teardown function—never use `$effect` to mirror state.
- Use typed `Snippet` props rendered with `{@render ...}` instead of deprecated `<slot>` patterns for type-safe component composition.
- Use `$state.raw()` for large immutable API response arrays that are replaced wholesale rather than mutated deeply.
- Extract shared reactive stores into `.svelte.ts` modules with class-based `$state` fields and explicit mutation methods.

## 2. Keyed Iteration, Accessible Widgets & Compile-Time Verification

- Always supply an explicit identity key in `{#each items as item (item.id)}` loops so DOM nodes and focus states remain stable across filtering and reordering.
- Implement complete keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`) and ARIA roles (`listbox`, `option`, `aria-activedescendant`) on custom interactive controls.
- Enforce `svelte-check --threshold error` in CI so template type errors and Svelte a11y compiler warnings fail builds immediately.
- Prefer native Svelte event attributes (`onclick`, `onkeydown`) over legacy `on:click` directives in Svelte 5 components.
- Keep component CSS scoped inside `<style>` blocks and rely on CSS custom properties for parent theme overrides.
