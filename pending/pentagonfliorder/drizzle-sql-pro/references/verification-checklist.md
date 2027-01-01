# Drizzle SQL Pro — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Financial columns use `bigint({ mode: 'bigint' })` or exact `numeric`, and mutable balance writes lock rows via `.for('update')` inside `db.transaction`.
- [ ] Every dynamic filter uses typed Drizzle operators or bound `sql` parameters with zero `sql.raw()` string interpolation.
- [ ] Paginated queries align with composite indexes (`(accountId, createdAt, id)`) and cap `safeLimit` to `1..100`.

## 2. Runtime & Reliability Verification

- [ ] Concurrent debit integration test against a single account prevents overdrafts and enforces unique `idempotency_key` rejection.
- [ ] `EXPLAIN (ANALYZE, BUFFERS)` confirms `listLedgerPage` executes via `idx_ledger_account_cursor` without sequential scans.
- [ ] Generated Drizzle SQL migrations apply cleanly up and pass schema drift verification against PostgreSQL.
