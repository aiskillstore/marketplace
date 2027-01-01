---
name: playwright
description: "Production Playwright end-to-end testing using isolated `test.extend` fixtures, accessible role/label locators, deterministic `page.route` network mocking, web-first assertions, and zero-flake CI traces."
license: MIT
metadata:
  category: "Browser E2E & Automation"
  version: "2.4.0"
---

# Playwright

Production Playwright end-to-end testing using isolated `test.extend` fixtures, accessible role/label locators, deterministic `page.route` network mocking, web-first assertions, and zero-flake CI traces.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-playwright.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/playwright/scripts/check-playwright.mjs --json || node "$HOME/.agents/skills/playwright/scripts/check-playwright.mjs" --json || node "%USERPROFILE%/.agents/skills/playwright/scripts/check-playwright.mjs" --json || node .claude/skills/playwright/scripts/check-playwright.mjs --json || node .cursor/skills/playwright/scripts/check-playwright.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/playwright/scripts/check-playwright.mjs`, `.claude/skills/playwright/scripts/check-playwright.mjs`, `.cursor/skills/playwright/scripts/check-playwright.mjs` and global `-g` installs at `~/.agents/skills/playwright/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Writing deterministic Playwright E2E suites with `getByRole`, `getByLabel`, and auto-retrying web-first assertions
- Building reusable authenticated or seeded browser contexts via typed `test.extend` fixtures
- Intercepting unstable third-party endpoints cleanly with `page.route` while asserting request payloads
- Configuring Playwright CI sharding, trace-on-first-retry artifacts, and uncaught `pageerror` failure gates

## Architecture & Implementation Rules

### 1. Resilient User-Facing Locators & Web-First Auto-Waiting
- Target elements by accessible semantics (`getByRole`, `getByLabel`, `getByPlaceholder`) first, falling back to `getByTestId` only when no unambiguous ARIA landmark exists; never couple specs to brittle CSS class chains or deep XPaths.
- Use Playwright web-first assertions (`await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveURL()`) so waiting and retrying are built into every assertion.
- Ban arbitrary `page.waitForTimeout()` sleeps completely; wait on concrete network responses, URL transitions, or visible DOM state changes.

### 2. Isolated Browser Contexts, Network Determinism & CI Traceability
- Keep every test completely independent with fresh browser contexts and isolated test data—never rely on execution order or leftover storage state from a previous spec.
- Stub external payment, analytics, or third-party APIs via `page.route()` with explicit status codes and schema-valid JSON responses rather than hitting live vendor sandboxes in CI.
- Enable `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, and bounded `retries` in `playwright.config.ts` so flakes produce actionable forensic bundles without bloating green runs.

### 3. Reference Pattern (`e2e/checkout-flow.spec.ts`)

```typescript
import { test as base, expect } from "@playwright/test";

interface CheckoutFixtures {
  readonly uncaughtErrors: string[];
}

const test = base.extend<CheckoutFixtures>({
  uncaughtErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await use(errors);
    expect(errors, "Unexpected uncaught browser page errors").toEqual([]);
  },
});

test.describe("Cart checkout submission", () => {
  test("applies promo code and confirms order receipt", async ({ page, uncaughtErrors }) => {
    let submittedPromo: string | null = null;

    await page.route("**/api/v1/checkout/quote", async (route) => {
      const body = route.request().postDataJSON() as { promoCode?: string };
      submittedPromo = body.promoCode ?? null;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ subtotalCents: 4900, discountCents: 900, totalCents: 4000 }),
      });
    });

    await page.route("**/api/v1/checkout/confirm", async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ orderNumber: "ORD-84219", status: "confirmed" }),
      });
    });

    await test.step("Open checkout and apply discount code", async () => {
      await page.goto("/checkout");
      await page.getByLabel("Promo code").fill("SPRING18");
      await page.getByRole("button", { name: "Apply code" }).click();
      await expect(page.getByRole("status")).toContainText("$40.00");
      expect(submittedPromo).toBe("SPRING18");
    });

    await test.step("Submit order and verify confirmation receipt", async () => {
      await page.getByRole("button", { name: "Place order" }).click();
      await expect(page).toHaveURL(/\/orders\/ORD-84219$/);
      await expect(page.getByRole("heading", { name: /Order ORD-84219/i })).toBeVisible();
    });

    expect(uncaughtErrors).toHaveLength(0);
  });
});
```

## Playwright Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Playwright modules, use the bundled read-only workspace inspector to inspect `playwright.config.ts`, `package.json`, `tsconfig.json`, target `*.spec.ts, *.test.ts, *.ts` files, and Playwright architectural gates (`pageErrorFixtureAssertion`, `deterministicPageRouteFulfill`, `accessibleRoleAndLabelLocators`, `noHardcodedWaitForTimeoutSleepsHygiene`) before modifying files:

```console
node .agents/skills/playwright/scripts/check-playwright.mjs --json
```

*(If loaded from `.cursor/skills/playwright` or `.claude/skills/playwright`, run the corresponding `scripts/check-playwright.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`playwrightConfigAndPkgReady`, `targetFilesFound`, `pageErrorFixtureAssertion`, `deterministicPageRouteFulfill`, `accessibleRoleAndLabelLocators`, `noHardcodedWaitForTimeoutSleepsHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `playwrightConfigAndPkgReady`, `targetFilesFound`, `pageErrorFixtureAssertion`, `deterministicPageRouteFulfill`, `accessibleRoleAndLabelLocators`, or `noHardcodedWaitForTimeoutSleepsHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Playwright manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit `playwright.config.ts` projects, fixture isolation, locator resilience, and network stub coverage before adding or stabilizing E2E specs. Run `node .agents/skills/playwright/scripts/check-playwright.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/playwright/scripts/check-playwright.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
