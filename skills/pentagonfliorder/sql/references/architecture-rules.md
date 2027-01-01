# SQL — Detailed Architecture Guide (PostgreSQL SQL / Keyset Seek Pagination, FOR UPDATE SKIP LOCKED & Window Analytics)

## 1. Sargable Predicates, Keyset Pagination & Non-Blocking Indexes

- Keep filter columns unwrapped on the left side of predicates (`created_at >= $1 AND created_at < $2` instead of `DATE(created_at) = $1`) so the planner can use B-tree index range scans.
- Use tuple keyset pagination (`WHERE tenant_id = $1 AND (created_at, id) < ($2, $3) ORDER BY created_at DESC, id DESC LIMIT $4`) backed by a matching composite index instead of `OFFSET`, which scans and discards skipped rows.
- Always create production indexes with `CREATE INDEX CONCURRENTLY` and set explicit `SET lock_timeout = '2s';` before any DDL `ALTER TABLE` so a queued lock cannot pile up application queries.
- Validate new `CHECK` and `FOREIGN KEY` constraints in two phases (`ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT`) to avoid holding `ACCESS EXCLUSIVE` locks during full-table verification.
- Include secondary columns via `INCLUDE (...)` on covering indexes to unlock `Index Only Scan` execution with minimal heap fetches when tables stay well-vacuumed.
- Avoid `SELECT *` in application queries and views; enumerate exact columns so schema additions cannot break downstream decoders or defeat covering indexes.
- Inspect `EXPLAIN (ANALYZE, BUFFERS)` for `shared read` spikes, `Buffers: temp written` sort/hash spills, and nested-loop explosions caused by stale `ANALYZE` statistics.

## 2. Lock-Free Worker Claiming, CTE Boundaries & Window Analytics

- Claim batched queue or outbox rows atomically inside a single `WITH claimed AS (SELECT id ... FOR UPDATE SKIP LOCKED LIMIT $1) UPDATE ... RETURNING` statement so concurrent workers never block on each other's locked rows.
- Maintain strict deterministic lock ordering (`ORDER BY id ASC`) whenever a transaction updates multiple rows across accounts or orders to prevent circular deadlocks (`40P01`).
- Compute rolling time-series sums, percentiles, and top-N-per-group metrics in one scan using `WINDOW` / `OVER (PARTITION BY ... ORDER BY ...)` frames rather than correlated subqueries.
- Bound every production query with explicit `statement_timeout` and parameterized placeholders (`$1`, `$2`) — never concatenate untrusted strings into SQL statements.
- Use `ON CONFLICT (...) DO UPDATE` (or `DO NOTHING`) with explicit conflict targets for idempotent upserts rather than check-then-insert patterns that race under concurrency.
- Remember that PostgreSQL 12+ inlines non-recursive CTEs unless marked `MATERIALIZED`; profile whether an optimization fence helps or hurts selectivity before forcing materialization.
- Monitor `pg_stat_statements` by total execution time (`total_exec_time`) and mean buffer reads (`shared_blks_hit + shared_blks_read`) rather than single slowest outlier queries alone.
