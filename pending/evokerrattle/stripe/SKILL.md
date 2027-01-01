---
name: stripe
description: "Production Stripe integration patterns enforcing raw-body webhook signature verification, transactional event-ID deduplication, integer minor-unit accounting, and server-authoritative entitlement reconciliation."
license: MIT
metadata:
  category: "Payments And Billing"
  version: "2.4.0"
---

# Stripe

Production Stripe integration patterns enforcing raw-body webhook signature verification, transactional event-ID deduplication, integer minor-unit accounting, and server-authoritative entitlement reconciliation.

## When to Use

Apply this skill when working on tasks involving:

- Verifying Stripe webhook `stripe-signature` headers over unparsed raw request bytes with replay tolerance
- Synchronizing Stripe Checkout sessions, invoices, and subscription lifecycle transitions into an internal ledger
- Eliminating duplicate charges and race conditions using deterministic Stripe `idempotencyKey` request options
- Handling Strong Customer Authentication (SCA / 3DS2) and asynchronous payment methods without trusting success URLs
- Reconciling multi-currency integer minor units (`amount_paid`, `currency`) and tax breakdown objects accurately
- Migrating Stripe API versions safely with pinned `apiVersion` strings and webhook event schema guards

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-stripe.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/stripe/scripts/check-stripe.mjs --json || node .claude/skills/stripe/scripts/check-stripe.mjs --json || node .cursor/skills/stripe/scripts/check-stripe.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/stripe/scripts/check-stripe.mjs`, `.claude/skills/stripe/scripts/check-stripe.mjs`, or `.cursor/skills/stripe/scripts/check-stripe.mjs`.)*

## Architecture & Implementation Rules

### 1. Raw-Body Signature Verification & Transactional Idempotency
- Pass the exact raw UTF-8 `Buffer` request body alongside `stripe-signature` and `runtimeEnv.STRIPE_WEBHOOK_SECRET` into `stripe.webhooks.constructEvent`; never re-serialize parsed JSON before verifying HMAC signatures.
- Record every handled Stripe `event.id` in a unique-indexed `processed_stripe_events` table inside the exact same database transaction that mutates entitlements, returning HTTP `200` on duplicate redeliveries.
- Never grant paid entitlements from client-side Checkout `success_url` redirects alone; treat verified `checkout.session.completed` and `invoice.paid` webhooks (or server-side `checkout.sessions.retrieve`) as the sole source of truth.
- Attach deterministic `idempotencyKey` values (UUIDv5 or SHA-256 of `(operation, orderId, attemptRevision)`) to every mutating Stripe API call (`paymentIntents.create`, `subscriptions.create`, `refunds.create`).

### 2. Minor-Unit Precision, Price Authority & Subscription Lifecycle Hygiene
- Store and compute all monetary figures strictly in integer minor units (e.g., USD cents, JPY yen) paired with lowercase ISO-4217 currency codes; never convert Stripe amounts through IEEE-754 floats.
- Reference server-owned Stripe `Price` IDs from an allowlisted catalog rather than accepting arbitrary `unit_amount` values or coupon codes directly from browser request bodies.
- Model all Stripe subscription states (`incomplete`, `trialing`, `active`, `past_due`, `canceled`, `unpaid`) explicitly and map `customer.subscription.deleted` plus `invoice.payment_failed` to deterministic access-control policies.
- Isolate restricted API keys (`rk_...` stored solely in secrets managers / env vars) by service role so billing read jobs cannot issue refunds or modify customer payment methods.

### 3. Reference Pattern (`src/payments/stripeWebhookHandler.ts`)

```typescript
import Stripe from 'stripe';

export interface BillingLedgerTx {
  recordEventOnce(eventId: string, eventType: string): Promise<boolean>;
  activateEntitlement(params: { customerId: string; subscriptionId: string; amountPaidMinor: number; currency: string }): Promise<void>;
  revokeEntitlement(customerId: string, subscriptionId: string): Promise<void>;
}

export interface LedgerDatabase {
  withTransaction<T>(fn: (tx: BillingLedgerTx) => Promise<T>): Promise<T>;
}

export const PINNED_STRIPE_API_VERSION: Stripe.StripeConfig['apiVersion'] = '2025-02-24.acacia';
const resolveObjectId = (ref: string | { readonly id: string } | null | undefined): string | null =>
  typeof ref === 'string' ? ref : ref?.id ?? null;

export function createStripeClient(): Stripe {
  const apiKeys = runtimeEnv.STRIPE_SECRET_KEY;
  if (!apiKeys) throw new Error('Missing STRIPE_SECRET_KEY environment variable');
  return new Stripe(apiKeys, { apiVersion: PINNED_STRIPE_API_VERSION, maxNetworkRetries: 2, timeout: 10_000 });
}

export async function handleStripeWebhook(
  rawBody: Buffer, signatureHeader: string | undefined, stripe: Stripe, db: LedgerDatabase,
): Promise<{ readonly status: number; readonly body: string }> {
  const webhookSecret = runtimeEnv.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) throw new Error('Missing STRIPE_WEBHOOK_SECRET environment variable');
  if (!signatureHeader) return { status: 400, body: 'Missing stripe-signature header' };

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signatureHeader, webhookSecret, 300);
  } catch {
    return { status: 400, body: 'Invalid Stripe webhook signature' };
  }

  return db.withTransaction(async (tx) => {
    if (!(await tx.recordEventOnce(event.id, event.type))) {
      return { status: 200, body: 'duplicate_event_ignored' };
    }
    if (event.type === 'checkout.session.completed') {
      const s = event.data.object as Stripe.Checkout.Session;
      const customerId = resolveObjectId(s.customer), subscriptionId = resolveObjectId(s.subscription);
      if (s.payment_status === 'paid' && customerId && subscriptionId) {
        await tx.activateEntitlement({
          customerId, subscriptionId,
          amountPaidMinor: s.amount_total ?? 0, currency: (s.currency ?? 'usd').toLowerCase(),
        });
      }
    } else if (event.type === 'invoice.paid') {
      const inv = event.data.object as Stripe.Invoice & { readonly subscription?: string | { readonly id: string } | null };
      const customerId = resolveObjectId(inv.customer);
      const subscriptionId = resolveObjectId(inv.subscription ?? inv.parent?.subscription_details?.subscription);
      if (customerId && subscriptionId) {
        await tx.activateEntitlement({
          customerId, subscriptionId,
          amountPaidMinor: inv.amount_paid, currency: inv.currency.toLowerCase(),
        });
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = resolveObjectId(sub.customer);
      if (customerId) await tx.revokeEntitlement(customerId, sub.id);
    }
    return { status: 200, body: 'processed' };
  });
}
```

## Stripe Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Stripe modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Stripe architectural gates (`pinnedStripeApiVersionAndEnvSecrets`, `rawBufferConstructEventWithTolerance`, `transactionalEventDedupAndPaidCheck`, `noJsonStringifiedStripeWebhookBodyHygiene`) before modifying files:

```console
node .agents/skills/stripe/scripts/check-stripe.mjs --json
```

*(If loaded from `.cursor/skills/stripe` or `.claude/skills/stripe`, run the corresponding `scripts/check-stripe.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`stripeSdkPackageReady`, `targetFilesFound`, `pinnedStripeApiVersionAndEnvSecrets`, `rawBufferConstructEventWithTolerance`, `transactionalEventDedupAndPaidCheck`, `noJsonStringifiedStripeWebhookBodyHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `stripeSdkPackageReady`, `targetFilesFound`, `pinnedStripeApiVersionAndEnvSecrets`, `rawBufferConstructEventWithTolerance`, `transactionalEventDedupAndPaidCheck`, or `noJsonStringifiedStripeWebhookBodyHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Stripe manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect webhook route body-parser middleware, `processed_stripe_events` unique constraints, and Stripe SDK `apiVersion` pinning. Run `node .agents/skills/stripe/scripts/check-stripe.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/stripe/scripts/check-stripe.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
