# HTML — Detailed Architecture Guide (Semantic HTML5 / WAI-ARIA / WCAG 2.2 Accessibility)

## 1. Landmark Hierarchy, Native Controls & First-Rule-of-ARIA Discipline

- Structure every page with exact top-level landmarks (`<header>`, `<nav aria-label>`, single `<main id="main-content">`, `<footer>`), a keyboard-accessible skip link, and a non-skipping heading outline (`h1` -> `h2` -> `h3`).
- Follow the First Rule of ARIA: use native HTML elements (`<button type="button">`, `<a href>`, `<dialog>`, `<input>`) that supply keyboard and screen-reader behavior automatically instead of `role="button"` on `<div>`.
- Declare `<!doctype html>`, `<html lang="en">`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, and never disable pinch-zoom (`user-scalable=no`).
- Provide visible `:focus-visible` outlines with >= 3:1 contrast ratio on every focusable element and verify tab order follows logical DOM reading order without positive `tabindex` hacks.
- Ensure every `<img>` carries meaningful `alt` text describing its informational content, or `alt=""` (explicit empty attribute) for purely decorative graphics.

## 2. Accessible Data Tables, Forms & Machine-Readable Semantics

- Equip every data `<table>` with a descriptive `<caption>`, explicit `<thead>`/`<tbody>`, and `<th scope="col">` / `<th scope="row">` headers so assistive technologies announce cell context accurately.
- Associate every form control via explicit `<label for="...">`, connect field hints and error messages through `aria-describedby`, and mark live status regions with `aria-live="polite"` or `role="alert"`.
- Use semantic inline elements (`<time datetime="...">`, `<abbr title="...">`, `<figure>` + `<figcaption>`, `<dl>/<dt>/<dd>`) so browsers, readers, and parsers extract structured meaning natively.
- Escape all interpolated dynamic text cleanly and forbid inline `javascript:` URLs or inline event attributes (`onclick=`) so strict Content-Security-Policy headers work without `'unsafe-inline'` scripts.
- Validate generated HTML5 markup with the W3C Nu HTML Checker (`vnu`) and automated axe-core WCAG 2.2 AA rules in CI.
