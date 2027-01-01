# SQL — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All list endpoints use composite keyset pagination (`(created_at, id) < ($2, $3)`) with bounded `LIMIT` instead of deep `OFFSET`.
- [ ] Queue and outbox claim queries use `FOR UPDATE SKIP LOCKED` inside a single `CTE ... UPDATE ... RETURNING` statement.
- [ ] Production index DDL uses `CREATE INDEX CONCURRENTLY` preceded by an explicit `SET lock_timeout` guard.
- [ ] All filter predicates are sargable (no functions wrapping indexed timestamp or lookup columns) and strictly parameterized.
- [ ] Multi-row updates acquire locks in deterministic primary-key order to prevent circular deadlocks.

## 2. Runtime & Reliability Verification

- [ ] `EXPLAIN (ANALYZE, BUFFERS)` proves keyset queries hit `idx_orders_tenant_keyset` via `Index Only Scan` with bounded buffer reads.
- [ ] Parallel 8-worker outbox stress test delivers every pending event exactly once with zero lock waits or duplicate claims.
- [ ] Rolling 7-day window query handles sparse calendar gaps accurately using `RANGE BETWEEN INTERVAL '6 days' PRECEDING`.
