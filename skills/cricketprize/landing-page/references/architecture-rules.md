# Landing Page — Detailed Architecture Guide (Semantic HTML5 / Critical CSS / Core Web Vitals)

## 1. LCP Hero Priority, Zero-CLS Media Sizing & Critical Rendering Path

- Declare explicit `width` and `height` attributes on every hero `<img>`, set `fetchpriority="high"` on the single LCP hero image, and never apply `loading="lazy"` above the fold.
- Inline minimal above-the-fold CSS inside `<style>` with cascade `@layer` ordering, use system font stacks or `font-display: swap` with metric-matched fallbacks, and defer non-critical scripts.
- Keep initial HTML + critical CSS under 14 KiB compressed so the first TCP round-trip paints the headline, value proposition, and primary CTA without blocking on third-party tags.
- Serve AVIF with WebP and PNG/JPEG fallback via `<picture>` and responsive `srcset`/`sizes` descriptors matched to real viewport breakpoints.
- Audit every third-party analytics or chat script against INP (`<= 200ms`); defer or proxy tag loading off the main thread so hero interactions remain instantaneous.

## 2. Semantic Conversion Hierarchy, Progressive Forms & Accessible UX

- Enforce a single `<h1>` stating the concrete offer, followed by one primary CTA button above the fold and scannable social-proof/benefit sections linked by `aria-labelledby`.
- Build lead-capture forms with native `<form method="post">`, explicit `<label for>`, `autocomplete` tokens, and server-side validation so conversion works even before JS loads.
- Use native `<details>` / `<summary>` disclosure widgets for FAQ sections instead of custom accordion JavaScript, preserving keyboard navigation and zero hydration cost.
- Reserve a fixed `min-height` container for announcement bars, pricing toggles, and error alerts so dynamic states never push page content downward.
- Verify canonical `<link rel="canonical">`, Open Graph tags, and concise `<meta name="description">` are emitted statically in server HTML for crawler parity.
