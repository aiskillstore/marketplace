---
name: sql
description: "Production relational SQL engineering covering keyset seek pagination, concurrent transactional outbox claiming with `FOR UPDATE SKIP LOCKED`, sargable predicates, `CREATE INDEX CONCURRENTLY`, and window functions."
license: MIT
metadata:
  category: "ORMs And Relational Databases"
  version: "2.4.0"
---

# SQL

Production relational SQL engineering covering keyset seek pagination, concurrent transactional outbox claiming with `FOR UPDATE SKIP LOCKED`, sargable predicates, `CREATE INDEX CONCURRENTLY`, and window functions.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-sql.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/sql/scripts/check-sql.mjs --json || node "$HOME/.agents/skills/sql/scripts/check-sql.mjs" --json || node "%USERPROFILE%/.agents/skills/sql/scripts/check-sql.mjs" --json || node .claude/skills/sql/scripts/check-sql.mjs --json || node .cursor/skills/sql/scripts/check-sql.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/sql/scripts/check-sql.mjs`, `.claude/skills/sql/scripts/check-sql.mjs`, `.cursor/skills/sql/scripts/check-sql.mjs` and global `-g` installs at `~/.agents/skills/sql/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Replacing slow O(N) `OFFSET` pagination with O(log N) composite keyset seek pagination
- Implementing contention-free job queues or transactional outbox workers with `FOR UPDATE SKIP LOCKED`
- Eliminating full-table scans by rewriting non-sargable `DATE(col)` or `LOWER(col)` predicates
- Building single-pass rolling totals, rankings, and deduplication using SQL window functions (`OVER (...)`)
- Reading `EXPLAIN (ANALYZE, BUFFERS)` plans to fix row-estimation skew, hash spills, and lock waits
- Shipping zero-downtime DDL using `CREATE INDEX CONCURRENTLY`, `NOT VALID` constraints, and `lock_timeout`

## Architecture & Implementation Rules

### 1. Sargable Predicates, Keyset Pagination & Non-Blocking Indexes
- Keep filter columns unwrapped on the left side of predicates (`created_at >= $1 AND created_at < $2` instead of `DATE(created_at) = $1`) so the planner can use B-tree index range scans.
- Use tuple keyset pagination (`WHERE tenant_id = $1 AND (created_at, id) < ($2, $3) ORDER BY created_at DESC, id DESC LIMIT $4`) backed by a matching composite index instead of `OFFSET`, which scans and discards skipped rows.
- Always create production indexes with `CREATE INDEX CONCURRENTLY` and set explicit `SET lock_timeout = '2s';` before any DDL `ALTER TABLE` so a queued lock cannot pile up application queries.
- Validate new `CHECK` and `FOREIGN KEY` constraints in two phases (`ADD CONSTRAINT ... NOT VALID`, then `VALIDATE CONSTRAINT`) to avoid holding `ACCESS EXCLUSIVE` locks during full-table verification.

### 2. Lock-Free Worker Claiming, CTE Boundaries & Window Analytics
- Claim batched queue or outbox rows atomically inside a single `WITH claimed AS (SELECT id ... FOR UPDATE SKIP LOCKED LIMIT $1) UPDATE ... RETURNING` statement so concurrent workers never block on each other's locked rows.
- Maintain strict deterministic lock ordering (`ORDER BY id ASC`) whenever a transaction updates multiple rows across accounts or orders to prevent circular deadlocks (`40P01`).
- Compute rolling time-series sums, percentiles, and top-N-per-group metrics in one scan using `WINDOW` / `OVER (PARTITION BY ... ORDER BY ...)` frames rather than correlated subqueries.
- Bound every production query with explicit `statement_timeout` and parameterized placeholders (`$1`, `$2`) — never concatenate untrusted strings into SQL statements.

### 3. Reference Pattern (`db/postgres/keyset_and_outbox.sql`)

```sql
-- 1. Non-blocking partial covering index for tenant keyset pagination
SET lock_timeout = '2s';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_tenant_keyset
  ON orders (tenant_id, created_at DESC, id DESC)
  INCLUDE (status, total_cents)
  WHERE deleted_at IS NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_outbox_pending_claim
  ON outbox_events (available_at ASC, id ASC)
  WHERE status = 'pending';

-- 2. O(log N) keyset pagination query (params: $1 tenant_id, $2 cursor_ts, $3 cursor_id, $4 limit)
SELECT
  id,
  status,
  total_cents,
  created_at
FROM orders
WHERE tenant_id = $1
  AND deleted_at IS NULL
  AND (
    $2::timestamptz IS NULL
    OR (created_at, id) < ($2::timestamptz, $3::uuid)
  )
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($4::int, 1), 100);

-- 3. Contention-free concurrent outbox batch claim (params: $1 worker_id, $2 batch_size)
WITH claimed AS (
  SELECT id
  FROM outbox_events
  WHERE status = 'pending'
    AND available_at <= now()
  ORDER BY available_at ASC, id ASC
  FOR UPDATE SKIP LOCKED
  LIMIT LEAST(GREATEST($2::int, 1), 50)
)
UPDATE outbox_events AS e
SET
  status = 'processing',
  locked_by = $1::text,
  locked_at = now(),
  attempt_count = e.attempt_count + 1
FROM claimed
WHERE e.id = claimed.id
RETURNING e.id, e.topic, e.payload, e.attempt_count;

-- 4. Single-pass rolling 7-day net revenue per tenant (params: $1 window_start)
SELECT
  tenant_id,
  order_day,
  daily_cents,
  SUM(daily_cents) OVER (
    PARTITION BY tenant_id
    ORDER BY order_day
    RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW
  ) AS rolling_7d_cents
FROM (
  SELECT
    tenant_id,
    date_trunc('day', created_at) AS order_day,
    SUM(total_cents) AS daily_cents
  FROM orders
  WHERE deleted_at IS NULL
    AND status = 'settled'
    AND created_at >= $1::timestamptz
  GROUP BY tenant_id, date_trunc('day', created_at)
) AS daily_totals
ORDER BY tenant_id, order_day;
```

## SQL Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing SQL modules, use the bundled read-only workspace inspector to inspect `db/postgres/keyset_and_outbox.sql`, `schema.sql`, `package.json`, target `*.sql` files, and SQL architectural gates (`lockTimeoutAndConcurrentCoveringIndex`, `compositeKeysetPaginationQuery`, `forUpdateSkipLockedOutboxAndWindowAnalytics`, `noDeepOffsetPaginationInSqlHygiene`) before modifying files:

```console
node .agents/skills/sql/scripts/check-sql.mjs --json
```

*(If loaded from `.cursor/skills/sql` or `.claude/skills/sql`, run the corresponding `scripts/check-sql.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`postgresSqlManifestReady`, `targetFilesFound`, `lockTimeoutAndConcurrentCoveringIndex`, `compositeKeysetPaginationQuery`, `forUpdateSkipLockedOutboxAndWindowAnalytics`, `noDeepOffsetPaginationInSqlHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `postgresSqlManifestReady`, `targetFilesFound`, `lockTimeoutAndConcurrentCoveringIndex`, `compositeKeysetPaginationQuery`, `forUpdateSkipLockedOutboxAndWindowAnalytics`, or `noDeepOffsetPaginationInSqlHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved SQL manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Capture `EXPLAIN (ANALYZE, BUFFERS)` plans and `pg_stat_statements` top buffer consumers before rewriting SQL queries or adding indexes. Run `node .agents/skills/sql/scripts/check-sql.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/sql/scripts/check-sql.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
