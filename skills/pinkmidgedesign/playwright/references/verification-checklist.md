# Playwright — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All specs select elements via accessible locators (`getByRole`, `getByLabel`) or explicit `getByTestId`, with zero `waitForTimeout` calls.
- [ ] `playwright.config.ts` configures `trace: 'on-first-retry'`, explicit `baseURL`, and strict `forbidOnly in CI environments`.
- [ ] Shared fixtures assert zero uncaught `pageerror` exceptions and isolate third-party APIs via `page.route`.

## 2. Runtime & Reliability Verification

- [ ] Running the suite with `--repeat-each=3` passes deterministically with zero order-dependent flakes.
- [ ] Forced failure runs attach complete Playwright trace zips showing DOM snapshots, console logs, and network payloads.
- [ ] Target browser engines (Chromium, Firefox, WebKit) pass core user-journey assertions cleanly in headless CI.
