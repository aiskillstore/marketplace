# CSS — Detailed Architecture Guide (Modern CSS / `@layer` Cascade Control, `@container` Queries, OKLCH Tokens & Logical Properties)

## 1. Deterministic Cascade Layers & Semantic Design Tokens

- Declare a top-level `@layer reset, tokens, layout, components, utilities;` order once at stylesheet entry so override precedence is governed by architecture rather than `!important` escalation.
- Define surface, text, border, and accent palettes through semantic custom properties in `oklch()` / `color-mix(in oklch, ...)` so dark mode and high-contrast themes swap cleanly via tokens.
- Keep selector specificity flat (single class or `:where()` defaults) and avoid deep descendant chains coupled to transient DOM nesting.
- Use `color-scheme: light dark` paired with `light-dark()` so native scrollbars, form controls, and custom tokens stay visually consistent.
- Reserve `z-index` values to a small documented token scale or promote overlays into the browser top layer via native `<dialog>` and `popover`.

## 2. Container-Driven Layout, Logical Properties & Accessible Motion

- Scope reusable card and sidebar layouts to `@container` queries (`container-type: inline-size`) instead of viewport media queries so components adapt to any grid slot.
- Write spacing, sizing, and borders with CSS logical properties (`inline-size`, `padding-block`, `margin-inline`, `border-inline-start`) for effortless LTR/RTL internationalization.
- Animate strictly compositor-friendly properties (`transform`, `opacity`), provide crisp `:focus-visible` rings, and neutralize transitions under `@media (prefers-reduced-motion: reduce)`.
- Reserve layout geometry (`aspect-ratio`, explicit min-heights) for media containers so asynchronous images and web fonts never trigger cumulative layout shift.
- Use `@starting-style` for progressive enter animations on disclosed elements without JavaScript layout reads.
