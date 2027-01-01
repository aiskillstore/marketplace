---
name: landing-page
description: "Production landing-page architecture optimizing LCP <= 2.5s, CLS <= 0.1, INP <= 200ms, semantic conversion hierarchy, progressive HTML forms, and zero-hydration static delivery."
license: MIT
metadata:
  category: "Growth SEO & Marketing"
  version: "2.4.0"
---

# Landing Page

Production landing-page architecture optimizing LCP <= 2.5s, CLS <= 0.1, INP <= 200ms, semantic conversion hierarchy, progressive HTML forms, and zero-hydration static delivery.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-landing-page.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/landing-page/scripts/check-landing-page.mjs --json || node "$HOME/.agents/skills/landing-page/scripts/check-landing-page.mjs" --json || node "%USERPROFILE%/.agents/skills/landing-page/scripts/check-landing-page.mjs" --json || node .claude/skills/landing-page/scripts/check-landing-page.mjs --json || node .cursor/skills/landing-page/scripts/check-landing-page.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/landing-page/scripts/check-landing-page.mjs`, `.claude/skills/landing-page/scripts/check-landing-page.mjs`, `.cursor/skills/landing-page/scripts/check-landing-page.mjs` and global `-g` installs at `~/.agents/skills/landing-page/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Designing high-converting marketing landing pages with sub-2.5s Largest Contentful Paint (LCP)
- Eliminating Cumulative Layout Shift (CLS) caused by web fonts, hero media, and late banners
- Replacing heavy client-side JS bundles with semantic HTML5 `<picture>`, `<details>`, and progressive `<form>` elements
- Auditing above-the-fold CTA clarity, structured metadata, and Core Web Vitals field budgets

## Architecture & Implementation Rules

### 1. LCP Hero Priority, Zero-CLS Media Sizing & Critical Rendering Path
- Declare explicit `width` and `height` attributes on every hero `<img>`, set `fetchpriority="high"` on the single LCP hero image, and never apply `loading="lazy"` above the fold.
- Inline minimal above-the-fold CSS inside `<style>` with cascade `@layer` ordering, use system font stacks or `font-display: swap` with metric-matched fallbacks, and defer non-critical scripts.
- Keep initial HTML + critical CSS under 14 KiB compressed so the first TCP round-trip paints the headline, value proposition, and primary CTA without blocking on third-party tags.

### 2. Semantic Conversion Hierarchy, Progressive Forms & Accessible UX
- Enforce a single `<h1>` stating the concrete offer, followed by one primary CTA button above the fold and scannable social-proof/benefit sections linked by `aria-labelledby`.
- Build lead-capture forms with native `<form method="post">`, explicit `<label for>`, `autocomplete` tokens, and server-side validation so conversion works even before JS loads.
- Use native `<details>` / `<summary>` disclosure widgets for FAQ sections instead of custom accordion JavaScript, preserving keyboard navigation and zero hydration cost.

### 3. Reference Pattern (`src/pages/landing.html`)

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Deterministic Build Pipeline — Cut CI Wait Times by 62%</title>
    <meta
      name="description"
      content="Content-addressed remote caching and hermetic test runners for engineering teams shipping daily."
    />
    <link rel="preload" as="image" href="/assets/hero-dashboard-1200.avif" type="image/avif" fetchpriority="high" />
    <style>
      @layer reset, tokens, layout;
      @layer tokens {
        :root {
          --bg: #0b0d12;
          --fg: #f3f5f8;
          --muted: #b6c0cf;
          --accent: #3b82f6;
          --surface: #141824;
          --radius: 0.75rem;
          --space-section: clamp(3rem, 6vw, 5.5rem);
        }
      }
      @layer layout {
        body {
          margin: 0;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          background: var(--bg);
          color: var(--fg);
          line-height: 1.55;
        }
        .wrap { max-width: 72rem; margin-inline: auto; padding-inline: 1.25rem; }
        .hero { display: grid; gap: 2rem; padding-block: var(--space-section); align-items: center; }
        @media (min-width: 56rem) { .hero { grid-template-columns: 1.05fr 0.95fr; } }
        .hero h1 { font-size: clamp(2rem, 4.2vw, 3.25rem); line-height: 1.1; margin: 0 0 1rem; }
        .cta-form { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
        .cta-form input { flex: 1 1 15rem; padding: 0.85rem 1rem; border-radius: var(--radius); border: 1px solid #334155; background: var(--surface); color: var(--fg); }
        .cta-form button { padding: 0.85rem 1.4rem; border-radius: var(--radius); border: 0; background: var(--accent); color: #fff; font-weight: 600; cursor: pointer; }
        .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
        picture img { display: block; width: 100%; height: auto; border-radius: var(--radius); }
        details { background: var(--surface); padding: 1rem 1.25rem; border-radius: var(--radius); margin-bottom: 0.75rem; }
      }
    </style>
  </head>
  <body>
    <main class="wrap">
      <section class="hero" aria-labelledby="hero-heading">
        <div>
          <h1 id="hero-heading">Deterministic CI builds in under 90 seconds.</h1>
          <p>
            Share hermetic build caches across every developer laptop and runner with zero YAML rewrites.
          </p>
          <form class="cta-form" action="/api/waitlist" method="post">
            <label class="sr-only" for="work-contact">Work email</label>
            <input
              id="work-contact"
              name="work_contact"
              type="email"
              autocomplete="email"
              placeholder="Enter work email"
              required
            />
            <button type="submit">Start free trial</button>
          </form>
        </div>
        <picture>
          <source srcset="/assets/hero-dashboard-1200.avif" type="image/avif" />
          <source srcset="/assets/hero-dashboard-1200.webp" type="image/webp" />
          <img
            src="/assets/hero-dashboard-1200.png"
            alt="Build cache hit-rate dashboard showing 94 percent artifact reuse"
            width="1200"
            height="750"
            fetchpriority="high"
            decoding="async"
          />
        </picture>
      </section>

      <section aria-labelledby="faq-heading">
        <h2 id="faq-heading">Frequently Asked Questions</h2>
        <details>
          <summary>How does artifact isolation work across branches?</summary>
          <p>Every cache key hashes compiler versions, lockfiles, and declared inputs so branch outputs never collide.</p>
        </details>
      </section>
    </main>
  </body>
</html>
```

## Landing Page Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Landing Page modules, use the bundled read-only workspace inspector to inspect `src/pages/landing.html`, `index.html`, `package.json`, target `*.html` files, and Landing Page architectural gates (`lcpPreloadAndHighPriorityHero`, `inlineLayeredCriticalCss`, `progressivePostFormWithLabels`, `noLazyLoadedHeroLcpHygiene`) before modifying files:

```console
node .agents/skills/landing-page/scripts/check-landing-page.mjs --json
```

*(If loaded from `.cursor/skills/landing-page` or `.claude/skills/landing-page`, run the corresponding `scripts/check-landing-page.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`landingHtmlAndAssetsReady`, `targetFilesFound`, `lcpPreloadAndHighPriorityHero`, `inlineLayeredCriticalCss`, `progressivePostFormWithLabels`, `noLazyLoadedHeroLcpHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `landingHtmlAndAssetsReady`, `targetFilesFound`, `lcpPreloadAndHighPriorityHero`, `inlineLayeredCriticalCss`, `progressivePostFormWithLabels`, or `noLazyLoadedHeroLcpHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Landing Page manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect hero media dimensions, critical CSS payload size, font loading directives, and above-the-fold conversion markup before editing. Run `node .agents/skills/landing-page/scripts/check-landing-page.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/landing-page/scripts/check-landing-page.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
