# CSS — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Global layer precedence (`@layer reset, tokens, layout, components, utilities`) is declared upfront with zero `!important` hacks in component rules.
- [ ] Color tokens maintain >= 4.5:1 text contrast across both light and dark `color-scheme` modes.
- [ ] Interactive controls define explicit `:focus-visible` outlines and disable non-essential animation under `prefers-reduced-motion: reduce`.

## 2. Runtime & Reliability Verification

- [ ] Components adapt cleanly inside narrow and wide parent grids via `@container` queries without horizontal overflow.
- [ ] Switching `dir="rtl"` mirrors logical padding and borders cleanly with zero misaligned margins.
- [ ] Page load and hover transitions incur zero forced layout recalculations or visible cumulative layout shift.
