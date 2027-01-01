# Svelte — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Components use Svelte 5 runes (`$props`, `$state`, `$derived`, `$effect`) cleanly without mixing legacy `$:` reactive labels.
- [ ] Every `{#each}` loop specifies a stable primitive key and interactive widgets wire full keyboard + ARIA semantics.
- [ ] `svelte-check` runs with zero TypeScript errors and zero suppressed Svelte accessibility warnings.

## 2. Runtime & Reliability Verification

- [ ] Filtering commands resets out-of-range active indices cleanly without throwing undefined access errors.
- [ ] Keyboard `ArrowDown`, `ArrowUp`, and `Enter` traverse and execute the highlighted option deterministically.
- [ ] Custom `empty` snippet renders cleanly when search queries match zero items.
