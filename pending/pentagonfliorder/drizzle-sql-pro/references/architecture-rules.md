# Drizzle SQL Pro — Detailed Architecture Guide (TypeScript / Drizzle ORM, PostgreSQL pgTable, Row Locking & Keyset Pagination)

## 1. Schema Precision, Parameterized SQL & Index-Aligned Queries

- Store monetary amounts as exact integer minor units (`bigint({ mode: 'bigint' })`) or fixed-scale `numeric` columns, never IEEE-754 floating-point `real`/`doublePrecision`.
- Define composite indexes directly in the `pgTable` third-argument callback matching every hot `WHERE` + `ORDER BY` predicate (`(tenantId, createdAt, id)`) for index-only keyset scans.
- Always pass dynamic values through Drizzle column helpers (`eq`, `and`, `lt`) or bound `sql` template parameters; never pass untrusted strings into `sql.raw()`.
- Use `returning()` on `insert` and `update` mutations to fetch database-generated defaults and timestamps in a single round trip.
- Keep Drizzle Kit SQL migrations reviewed in version control (`drizzle-kit generate`) and forbid destructive auto-push commands against production databases.

## 2. Atomic Row-Locked Transactions & Deterministic Keyset Pagination

- Lock mutable parent rows in canonical deterministic order (`ORDER BY id ASC`) using `.for('update')` inside `db.transaction` before verifying balances to prevent deadlocks and double-spends.
- Implement pagination with `(createdAt, id)` tuple keyset filters (`lt` / `or`) fetching `limit + 1` rows to compute `hasMore` without full-table `COUNT(*)` or deep `OFFSET` scans.
- Constrain pool connections and statement timeouts (`statement_timeout`) at the `pg.Pool` layer so runaway analytical queries cannot starve transactional workloads.
- Validate `EXPLAIN (ANALYZE, BUFFERS)` plans for every paginated query to confirm `Index Scan` or `Index Only Scan` rather than `Seq Scan`.
- Enforce database-level `CHECK` constraints and unique idempotency indexes as the final source of truth alongside TypeScript types.
