# Playwright — Detailed Architecture Guide (Playwright Test / Custom Fixtures, Accessible Locators, `page.route` & Trace Diagnostics)

## 1. Resilient User-Facing Locators & Web-First Auto-Waiting

- Target elements by accessible semantics (`getByRole`, `getByLabel`, `getByPlaceholder`) first, falling back to `getByTestId` only when no unambiguous ARIA landmark exists; never couple specs to brittle CSS class chains or deep XPaths.
- Use Playwright web-first assertions (`await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveURL()`) so waiting and retrying are built into every assertion.
- Ban arbitrary `page.waitForTimeout()` sleeps completely; wait on concrete network responses, URL transitions, or visible DOM state changes.
- Attach `page.on('pageerror', ...)` inside a shared test fixture so uncaught client exceptions fail the test even when visual assertions happen to pass.
- Group multi-step user journeys inside `test.step()` blocks so Playwright HTML reports and trace viewers pinpoint the exact failing interaction.

## 2. Isolated Browser Contexts, Network Determinism & CI Traceability

- Keep every test completely independent with fresh browser contexts and isolated test data—never rely on execution order or leftover storage state from a previous spec.
- Stub external payment, analytics, or third-party APIs via `page.route()` with explicit status codes and schema-valid JSON responses rather than hitting live vendor sandboxes in CI.
- Enable `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, and bounded `retries` in `playwright.config.ts` so flakes produce actionable forensic bundles without bloating green runs.
- Reuse authenticated session storage across specs via a dedicated setup project (`storageState`) rather than repeating login UI forms in every test case.
- Run critical checkout and auth flows across Chromium, Firefox, and WebKit projects on release branches to catch engine-specific layout or event discrepancies.
