# HTML — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every HTML document declares `<!doctype html>`, `<html lang>`, UTF-8 charset, zoom-friendly viewport, and a single `<main>` landmark.
- [ ] Interactive controls use native `<button>`, `<a href>`, `<dialog>`, and `<label for>` elements with zero `<div onclick>` patterns.
- [ ] Data tables include `<caption>`, `<thead>`/`<tbody>`, and explicit `<th scope>` headers with zero duplicate `id` attributes.

## 2. Runtime & Reliability Verification

- [ ] HTML5 validation (W3C Nu / axe-core WCAG 2.2 AA) reports zero serious or critical accessibility violations.
- [ ] Full keyboard-only navigation (`Tab`, `Shift+Tab`, `Enter`, `Escape`) reaches every control with visible `:focus-visible` indicators.
- [ ] Screen-reader landmark tree and heading outline read cleanly without skipped heading levels or unlabeled regions.
