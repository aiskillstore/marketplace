# Stripe — Detailed Architecture Guide (TypeScript / Stripe SDK, Webhook HMAC Verification & Idempotent Ledger Sync)

## 1. Raw-Body Signature Verification & Transactional Idempotency

- Pass the exact raw UTF-8 `Buffer` request body alongside `stripe-signature` and `process.env.STRIPE_WEBHOOK_SECRET` into `stripe.webhooks.constructEvent`; never re-serialize parsed JSON before verifying HMAC signatures.
- Record every handled Stripe `event.id` in a unique-indexed `processed_stripe_events` table inside the exact same database transaction that mutates entitlements, returning HTTP `200` on duplicate redeliveries.
- Never grant paid entitlements from client-side Checkout `success_url` redirects alone; treat verified `checkout.session.completed` and `invoice.paid` webhooks (or server-side `checkout.sessions.retrieve`) as the sole source of truth.
- Attach deterministic `idempotencyKey` values (UUIDv5 or SHA-256 of `(operation, orderId, attemptRevision)`) to every mutating Stripe API call (`paymentIntents.create`, `subscriptions.create`, `refunds.create`).
- Pin an explicit `apiVersion` on the `new Stripe(secretKey, { apiVersion })` client constructor and configure the Stripe webhook endpoint to emit the matching API version so payload shapes never drift unexpectedly.
- Handle out-of-order webhook arrivals gracefully by comparing `event.created` timestamps or fetching the canonical Stripe object (`stripe.subscriptions.retrieve`) before overwriting local subscription status.
- Keep webhook HTTP handlers fast (`< 3s` p99) by committing the verified event record and enqueuing heavy downstream fulfillment (PDF invoicing, external provisioning) onto an internal worker queue.

## 2. Minor-Unit Precision, Price Authority & Subscription Lifecycle Hygiene

- Store and compute all monetary figures strictly in integer minor units (e.g., USD cents, JPY yen) paired with lowercase ISO-4217 currency codes; never convert Stripe amounts through IEEE-754 floats.
- Reference server-owned Stripe `Price` IDs from an allowlisted catalog rather than accepting arbitrary `unit_amount` values or coupon codes directly from browser request bodies.
- Model all Stripe subscription states (`incomplete`, `trialing`, `active`, `past_due`, `canceled`, `unpaid`) explicitly and map `customer.subscription.deleted` plus `invoice.payment_failed` to deterministic access-control policies.
- Isolate restricted API keys (`rk_...` stored solely in secret managers / env vars) by service role so billing read jobs cannot issue refunds or modify customer payment methods.
- Verify `payment_status === 'paid'` inside `checkout.session.completed` handlers because delayed-notification methods (SEPA Direct Debit, ACH, Boleto) emit `completed` while funds remain `unpaid` until `checkout.session.async_payment_succeeded`.
- Use Stripe Customer Portal sessions for self-serve payment-method updates and cancellation flows instead of storing raw card metadata or building bespoke PCI-scoped forms.
- Run a nightly reconciliation job comparing Stripe Balance Transactions against internal ledger entries to catch missed webhooks or manual dashboard refunds.
