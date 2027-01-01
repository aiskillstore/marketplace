# Ecommerce — Detailed Architecture Guide (TypeScript / Transactional Inventory Reservation, Integer-Cent Cart Pricing & Order FSM)

## 1. Server-Authoritative Integer Pricing & Coupon Guardrails

- Resolve every SKU unit price, currency, weight, and tax category directly from the authoritative server catalog inside the checkout transaction; discard any price or discount total supplied by the client.
- Compute line subtotals, percentage discounts, shipping fees, and taxes exclusively in integer minor units (`cents`) with deterministic half-up rounding and clamp net totals strictly `>= 0`.
- Validate line quantities as bounded positive integers (`1 <= qty <= MAX_LINE_QTY`) and enforce single-use or mutually-exclusive coupon redemption rules atomically to eliminate negative-quantity or coupon-stacking exploits.
- Persist an immutable price snapshot (`unit_price_cents`, `tax_rate_bps`, `discount_cents`) on each `order_lines` row at checkout creation so later catalog edits never alter historical invoices or refund calculations.
- Allocate order-level fixed-amount discounts proportionally across eligible line items using the largest-remainder method so partial item refunds never over-refund the customer.
- Validate regional tax calculation inputs (shipping country/postal code, tax-exempt certificates) server-side prior to creating the payment intent so authorized totals match settled invoices penny-for-penny.
- Reject mixed-currency carts early with an explicit domain error code (`CURRENCY_MISMATCH`) rather than silently mixing minor-unit scales across currencies.

## 2. Optimistic Inventory Holds, TTL Expiry & Order State Machine

- Prevent overselling by executing atomic conditional stock reservations (`UPDATE inventory SET reserved = reserved + qty WHERE sku = $1 AND available - reserved >= $2`) bound to a short expiration TTL (e.g., 15 minutes).
- Key every checkout creation request on a caller-supplied `idempotencyKey` scoped to `(customerId, cartFingerprint)` so retry loops return the existing reservation instead of locking double inventory.
- Enforce an explicit order finite state machine (`reserved` -> `authorized` -> `paid` -> `shipped` | `expired` | `canceled` | `refunded`) rejecting illegal backward or duplicate transitions at the persistence layer.
- Run an idempotent background sweeper releasing expired `reserved` holds whose `expires_at <= now()` while verifying no in-flight payment capture succeeded right at the expiry boundary.
- Sort SKU reservation locks deterministically by `sku` string ascending before acquiring row locks inside multi-item checkout transactions to eliminate PostgreSQL/MySQL deadlocks.
- Separate `authorized` payment intents from `captured` settlements when physical fulfillment takes hours or requires fraud scoring, releasing authorization holds automatically on cancellation.
- Emit structured checkout funnel telemetry (`reservation_conflict`, `coupon_rejected`, `payment_declined`, `order_paid`) with correlation IDs to separate inventory contention from payment-gateway errors.
