# Landing Page — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Hero LCP media declares explicit `width`/`height`, `<link rel="preload" fetchpriority="high">`, and never sets `loading="lazy"`.
- [ ] Above-the-fold CSS is inlined cleanly with zero render-blocking third-party stylesheets or synchronous head scripts.
- [ ] Primary conversion `<form>` functions natively with `method="post"`, explicit `<label>`, and `autocomplete` hints without requiring JS hydration.

## 2. Runtime & Reliability Verification

- [ ] Lighthouse and CrUX/RUM field telemetry confirm LCP <= 2.5s, CLS <= 0.1, and INP <= 200ms on throttled mobile profiles.
- [ ] Color contrast meets WCAG 2.2 AA (>= 4.5:1 normal text, >= 3:1 large text/controls) across all CTA states.
- [ ] Zero layout shifts occur during web-font swap, hero image decode, or form validation error display.
