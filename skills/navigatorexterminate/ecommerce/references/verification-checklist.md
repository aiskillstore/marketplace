# Ecommerce — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All SKU unit prices, currencies, and tax rates load exclusively from authoritative server catalog rows.
- [ ] Line items enforce integer quantity bounds (`1..MAX_LINE_QTY`) and integer minor-unit (`cents`) arithmetic throughout.
- [ ] Multi-SKU inventory reservations sort SKU keys deterministically before acquiring transactional row locks.
- [ ] Checkout creation enforces caller `idempotencyKey` deduplication and sets explicit `expiresAtMs` reservation TTLs.
- [ ] Net totals clamp strictly `>= 0` and discount rates validate against bounded integer basis-point ceilings.

## 2. Runtime & Reliability Verification

- [ ] Concurrent checkout attempts exceeding remaining stock let exactly one reservation succeed while excess callers receive an out-of-stock conflict.
- [ ] Retrying checkout with an identical `idempotencyKey` returns the original quote without reserving additional inventory.
- [ ] Mixed-currency carts, negative quantities, or unknown SKUs fail closed prior to inventory mutation.
