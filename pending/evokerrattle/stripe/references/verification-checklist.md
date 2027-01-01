# Stripe — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Webhook endpoint disables JSON auto-parsing on its route and passes the unmodified `Buffer` into `constructEvent`.
- [ ] `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` load strictly from environment/secret storage with zero hardcoded keys.
- [ ] Database schema enforces a unique primary key on `processed_stripe_events(event_id)` committed in the entitlement transaction.
- [ ] Checkout fulfillment verifies `payment_status === 'paid'` and never grants access purely from frontend `success_url` query params.
- [ ] All monetary ledger columns use integer minor units (`BIGINT`) alongside lowercase ISO-4217 currency codes.

## 2. Runtime & Reliability Verification

- [ ] Replaying a signed webhook event via `stripe trigger` / local fixture returns HTTP `200` (`duplicate_event_ignored`) with zero duplicate grants.
- [ ] Tampering with one byte of the raw payload or submitting a timestamp older than `300s` fails closed with HTTP `400`.
- [ ] `customer.subscription.deleted` revokes entitlements atomically while out-of-order delayed webhooks cannot resurrect canceled plans.
