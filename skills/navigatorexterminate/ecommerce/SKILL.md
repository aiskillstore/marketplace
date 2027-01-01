---
name: ecommerce
description: "Production e-commerce checkout engineering enforcing server-authoritative catalog pricing, integer minor-unit cart arithmetic, TTL-bounded optimistic inventory reservations, and idempotent order state machines."
license: MIT
metadata:
  category: "Payments And Billing"
  version: "2.4.0"
---

# Ecommerce

Production e-commerce checkout engineering enforcing server-authoritative catalog pricing, integer minor-unit cart arithmetic, TTL-bounded optimistic inventory reservations, and idempotent order state machines.

## When to Use

Apply this skill when working on tasks involving:

- Building server-side checkout pricing engines using integer minor units for subtotals, discounts, shipping, and tax
- Preventing overselling under flash-sale concurrency via atomic inventory reservation holds with TTL expiration
- Hardening e-commerce cart APIs against client price tampering, coupon stacking abuse, and negative quantity payloads
- Designing explicit order fulfillment state machines (`draft` -> `reserved` -> `paid` -> `fulfilled` / `refunded`)
- Implementing idempotent checkout submission keys so mobile retries never create duplicate orders or double holds
- Reconciling abandoned cart stock holds via scheduled sweepers that release expired reservations cleanly

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-ecommerce.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/ecommerce/scripts/check-ecommerce.mjs --json || node .claude/skills/ecommerce/scripts/check-ecommerce.mjs --json || node .cursor/skills/ecommerce/scripts/check-ecommerce.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/ecommerce/scripts/check-ecommerce.mjs`, `.claude/skills/ecommerce/scripts/check-ecommerce.mjs`, or `.cursor/skills/ecommerce/scripts/check-ecommerce.mjs`.)*

## Architecture & Implementation Rules

### 1. Server-Authoritative Integer Pricing & Coupon Guardrails
- Resolve every SKU unit price, currency, weight, and tax category directly from the authoritative server catalog inside the checkout transaction; discard any price or discount total supplied by the client.
- Compute line subtotals, percentage discounts, shipping fees, and taxes exclusively in integer minor units (`cents`) with deterministic half-up rounding and clamp net totals strictly `>= 0`.
- Validate line quantities as bounded positive integers (`1 <= qty <= MAX_LINE_QTY`) and enforce single-use or mutually-exclusive coupon redemption rules atomically to eliminate negative-quantity or coupon-stacking exploits.
- Persist an immutable price snapshot (`unit_price_cents`, `tax_rate_bps`, `discount_cents`) on each `order_lines` row at checkout creation so later catalog edits never alter historical invoices or refund calculations.

### 2. Optimistic Inventory Holds, TTL Expiry & Order State Machine
- Prevent overselling by executing atomic conditional stock reservations (`UPDATE inventory SET reserved = reserved + qty WHERE sku = $1 AND available - reserved >= $2`) bound to a short expiration TTL (e.g., 15 minutes).
- Key every checkout creation request on a caller-supplied `idempotencyKey` scoped to `(customerId, cartFingerprint)` so retry loops return the existing reservation instead of locking double inventory.
- Enforce an explicit order finite state machine (`reserved` -> `authorized` -> `paid` -> `shipped` | `expired` | `canceled` | `refunded`) rejecting illegal backward or duplicate transitions at the persistence layer.
- Run an idempotent background sweeper releasing expired `reserved` holds whose `expires_at <= now()` while verifying no in-flight payment capture succeeded right at the expiry boundary.

### 3. Reference Pattern (`src/commerce/checkoutReservationService.ts`)

```typescript
export interface CartLineInput {
  readonly sku: string;
  readonly quantity: number;
}

export interface CatalogSku {
  readonly sku: string;
  readonly currency: string;
  readonly unitPriceCents: number;
  readonly taxRateBps: number;
}

export interface ReservationQuote {
  readonly reservationId: string;
  readonly idempotencyKey: string;
  readonly currency: string;
  readonly subtotalCents: number;
  readonly discountCents: number;
  readonly taxCents: number;
  readonly grandTotalCents: number;
  readonly expiresAtMs: number;
}

export interface CommerceStore {
  findByIdempotencyKey(key: string): Promise<ReservationQuote | null>;
  loadCatalogSkus(skus: readonly string[]): Promise<Map<string, CatalogSku>>;
  reserveInventory(sortedItems: readonly CartLineInput[], expiresAtMs: number): Promise<string>;
  saveQuote(quote: ReservationQuote): Promise<void>;
}

const MAX_LINE_QTY = 50;
const HOLD_TTL_MS = 15 * 60 * 1000;

export async function createCheckoutReservation(
  idempotencyKey: string, lines: readonly CartLineInput[], discountBps: number,
  store: CommerceStore, nowMs: number = Date.now(),
): Promise<ReservationQuote> {
  if (!idempotencyKey.trim() || lines.length === 0) throw new Error('idempotencyKey and cart lines required');
  if (!Number.isInteger(discountBps) || discountBps < 0 || discountBps > 9000) throw new RangeError('Invalid discountBps');
  const existing = await store.findByIdempotencyKey(idempotencyKey);
  if (existing) return existing;

  const merged = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_LINE_QTY) {
      throw new RangeError(`Invalid quantity for SKU ${line.sku}`);
    }
    merged.set(line.sku, (merged.get(line.sku) ?? 0) + line.quantity);
  }
  const sortedItems = [...merged.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([sku, quantity]) => ({ sku, quantity }));
  const catalog = await store.loadCatalogSkus(sortedItems.map((i) => i.sku));

  let currency = '', subtotalCents = 0, taxCents = 0;
  for (const item of sortedItems) {
    const skuRow = catalog.get(item.sku);
    if (!skuRow) throw new Error(`Unknown SKU: ${item.sku}`);
    if (!currency) currency = skuRow.currency;
    if (skuRow.currency !== currency) throw new Error('CURRENCY_MISMATCH across cart items');
    const lineGross = skuRow.unitPriceCents * item.quantity;
    subtotalCents += lineGross;
    taxCents += Math.round(((lineGross - Math.round((lineGross * discountBps) / 10_000)) * skuRow.taxRateBps) / 10_000);
  }
  const discountCents = Math.round((subtotalCents * discountBps) / 10_000);
  const grandTotalCents = Math.max(0, subtotalCents - discountCents + taxCents);
  const expiresAtMs = nowMs + HOLD_TTL_MS;
  const reservationId = await store.reserveInventory(sortedItems, expiresAtMs);
  const quote: ReservationQuote = { reservationId, idempotencyKey, currency, subtotalCents, discountCents, taxCents, grandTotalCents, expiresAtMs };
  await store.saveQuote(quote);
  return quote;
}
```

## Ecommerce Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Ecommerce modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Ecommerce architectural gates (`idempotencyAndDeterministicSkuLockSort`, `serverCatalogPricingAndCurrencyMatch`, `clampedGrandTotalAndReservationTtl`, `noClientSuppliedUnitPriceTrustHygiene`) before modifying files:

```console
node .agents/skills/ecommerce/scripts/check-ecommerce.mjs --json
```

*(If loaded from `.cursor/skills/ecommerce` or `.claude/skills/ecommerce`, run the corresponding `scripts/check-ecommerce.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`ecommerceCheckoutTsConfigReady`, `targetFilesFound`, `idempotencyAndDeterministicSkuLockSort`, `serverCatalogPricingAndCurrencyMatch`, `clampedGrandTotalAndReservationTtl`, `noClientSuppliedUnitPriceTrustHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `ecommerceCheckoutTsConfigReady`, `targetFilesFound`, `idempotencyAndDeterministicSkuLockSort`, `serverCatalogPricingAndCurrencyMatch`, `clampedGrandTotalAndReservationTtl`, or `noClientSuppliedUnitPriceTrustHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Ecommerce manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect SKU catalog pricing tables, inventory reservation locking order, and order FSM transition constraints before modifying checkout logic. Run `node .agents/skills/ecommerce/scripts/check-ecommerce.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/ecommerce/scripts/check-ecommerce.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
