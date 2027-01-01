---
name: html
description: "Production semantic HTML5 engineering patterns covering landmark outlines, native interactive elements (`<button>`, `<dialog>`, `<table>`), WAI-ARIA discipline, and WCAG 2.2 AA accessibility."
license: MIT
metadata:
  category: "Core Web Languages"
  version: "2.4.0"
---

# HTML

Production semantic HTML5 engineering patterns covering landmark outlines, native interactive elements (`<button>`, `<dialog>`, `<table>`), WAI-ARIA discipline, and WCAG 2.2 AA accessibility.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-html.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/html/scripts/check-html.mjs --json || node "$HOME/.agents/skills/html/scripts/check-html.mjs" --json || node "%USERPROFILE%/.agents/skills/html/scripts/check-html.mjs" --json || node .claude/skills/html/scripts/check-html.mjs --json || node .cursor/skills/html/scripts/check-html.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/html/scripts/check-html.mjs`, `.claude/skills/html/scripts/check-html.mjs`, `.cursor/skills/html/scripts/check-html.mjs` and global `-g` installs at `~/.agents/skills/html/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Authoring accessible, standards-compliant HTML5 documents, data tables, and navigation landmarks
- Replacing fragile `<div onclick>` and custom modal widgets with native `<button>`, `<a href>`, and `<dialog>` semantics
- Auditing heading hierarchy, skip links, form label associations, and WCAG 2.2 AA keyboard focus visibility
- Eliminating duplicate IDs, broken `<th scope>` table headers, and redundant or conflicting ARIA attributes

## Architecture & Implementation Rules

### 1. Landmark Hierarchy, Native Controls & First-Rule-of-ARIA Discipline
- Structure every page with exact top-level landmarks (`<header>`, `<nav aria-label>`, single `<main id="main-content">`, `<footer>`), a keyboard-accessible skip link, and a non-skipping heading outline (`h1` -> `h2` -> `h3`).
- Follow the First Rule of ARIA: use native HTML elements (`<button type="button">`, `<a href>`, `<dialog>`, `<input>`) that supply keyboard and screen-reader behavior automatically instead of `role="button"` on `<div>`.
- Declare `<!doctype html>`, `<html lang="en">`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, and never disable pinch-zoom (`user-scalable=no`).

### 2. Accessible Data Tables, Forms & Machine-Readable Semantics
- Equip every data `<table>` with a descriptive `<caption>`, explicit `<thead>`/`<tbody>`, and `<th scope="col">` / `<th scope="row">` headers so assistive technologies announce cell context accurately.
- Associate every form control via explicit `<label for="...">`, connect field hints and error messages through `aria-describedby`, and mark live status regions with `aria-live="polite"` or `role="alert"`.
- Use semantic inline elements (`<time datetime="...">`, `<abbr title="...">`, `<figure>` + `<figcaption>`, `<dl>/<dt>/<dd>`) so browsers, readers, and parsers extract structured meaning natively.

### 3. Reference Pattern (`src/templates/article-document.html`)

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Q4 Platform Reliability Report — Engineering Notes</title>
    <style>
      .skip-link { position: absolute; left: -9999px; }
      .skip-link:focus { position: static; display: inline-block; padding: 0.5rem 1rem; background: #1d4ed8; color: #fff; }
      :focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
      table { border-collapse: collapse; width: 100%; }
      th, td { border: 1px solid #cbd5e1; padding: 0.6rem 0.75rem; text-align: left; }
    </style>
  </head>
  <body>
    <a class="skip-link" href="#main-content">Skip to main content</a>

    <header>
      <nav aria-label="Primary">
        <ul>
          <li><a href="/">Overview</a></li>
          <li><a href="/reports" aria-current="page">Reliability Reports</a></li>
          <li><a href="/status">System Status</a></li>
        </ul>
      </nav>
    </header>

    <main id="main-content">
      <article aria-labelledby="report-title">
        <header>
          <h1 id="report-title">Q4 Platform Reliability Report</h1>
          <p>
            Published <time datetime="2026-12-23">December 23, 2026</time> by Core Infrastructure.
          </p>
        </header>

        <section aria-labelledby="slo-heading">
          <h2 id="slo-heading">Service Level Objective Summary</h2>
          <table>
            <caption>Quarterly availability and p99 latency across core production services</caption>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Availability</th>
                <th scope="col">p99 Latency</th>
                <th scope="col">Error Budget Remaining</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Edge API Gateway</th>
                <td>99.98%</td>
                <td>42 ms</td>
                <td>80%</td>
              </tr>
              <tr>
                <th scope="row">Billing Ledger</th>
                <td>99.99%</td>
                <td>68 ms</td>
                <td>90%</td>
              </tr>
            </tbody>
          </table>
        </section>

        <aside aria-labelledby="glossary-heading">
          <h2 id="glossary-heading">Measurement Notes</h2>
          <dl>
            <dt><abbr title="Service Level Objective">SLO</abbr></dt>
            <dd>Target proportion of good requests measured over a rolling 28-day window.</dd>
          </dl>
        </aside>
      </article>

      <dialog id="export-dialog" aria-labelledby="export-dialog-title">
        <h2 id="export-dialog-title">Export CSV Summary</h2>
        <form method="dialog">
          <p>Download the quarterly SLO table with UTC timestamps.</p>
          <button type="submit" value="cancel">Cancel</button>
          <button type="submit" value="confirm">Confirm export</button>
        </form>
      </dialog>
    </main>

    <footer>
      <p>Documentation licensed under MIT.</p>
    </footer>
  </body>
</html>
```

## HTML Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing HTML modules, use the bundled read-only workspace inspector to inspect `src/templates/article-document.html`, `index.html`, `package.json`, target `*.html` files, and HTML architectural gates (`doctypeLangSkipLinkAndMainLandmark`, `accessibleTableCaptionAndScopedHeaders`, `nativeDialogAndFocusVisibleStyles`, `noDivOnclickOrPositiveTabindexHygiene`) before modifying files:

```console
node .agents/skills/html/scripts/check-html.mjs --json
```

*(If loaded from `.cursor/skills/html` or `.claude/skills/html`, run the corresponding `scripts/check-html.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`semanticHtmlDocumentReady`, `targetFilesFound`, `doctypeLangSkipLinkAndMainLandmark`, `accessibleTableCaptionAndScopedHeaders`, `nativeDialogAndFocusVisibleStyles`, `noDivOnclickOrPositiveTabindexHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `semanticHtmlDocumentReady`, `targetFilesFound`, `doctypeLangSkipLinkAndMainLandmark`, `accessibleTableCaptionAndScopedHeaders`, `nativeDialogAndFocusVisibleStyles`, or `noDivOnclickOrPositiveTabindexHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved HTML manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect HTML5 landmark structure, heading hierarchy, form/table semantics, and keyboard focus styling before editing. Run `node .agents/skills/html/scripts/check-html.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/html/scripts/check-html.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
