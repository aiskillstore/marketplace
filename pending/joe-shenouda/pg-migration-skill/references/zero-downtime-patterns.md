# Zero-downtime patterns (expand and contract)

Use these playbooks when the analyzer reports PG002, PG003, PG007, PG008, or PG009 through PG015. The common idea: every database change must be compatible with the previous and next application release.

## 1. Concurrent index build

```sql
SET lock_timeout = '2s';
SET statement_timeout = '0';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_customer_id
  ON orders (customer_id);
```

- Run outside a transaction block.
- If the build fails, inspect `pg_index.indisvalid`. Drop an invalid index with `DROP INDEX CONCURRENTLY` and retry. Do not leave INVALID indexes in place.
- `CREATE UNIQUE INDEX CONCURRENTLY` can fail if duplicate values exist; clean duplicates first.

## 2. CHECK and FOREIGN KEY constraints

```sql
-- Migration 1: brief lock, no scan of existing rows
SET lock_timeout = '2s';
ALTER TABLE orders
  ADD CONSTRAINT orders_total_positive CHECK (total_cents > 0) NOT VALID;

-- Migration 2: scans under SHARE UPDATE EXCLUSIVE, does not block writes
SET lock_timeout = '2s';
ALTER TABLE orders VALIDATE CONSTRAINT orders_total_positive;
```

The initial `ADD CHECK ... NOT VALID` takes ACCESS EXCLUSIVE briefly; `ADD FOREIGN KEY ... NOT VALID` takes SHARE ROW EXCLUSIVE, which still blocks writes but allows SELECT. For a foreign key, verify that the referenced side has a suitable unique index before validating.

### NOT NULL constraints

On PostgreSQL 18+, add `NOT NULL` as a table constraint with `NOT VALID`, then validate it separately:

```sql
-- PostgreSQL 18+
SET lock_timeout = '2s';
ALTER TABLE orders
  ADD CONSTRAINT orders_customer_id_not_null NOT NULL customer_id NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_customer_id_not_null;
```

On PostgreSQL 14 through 17, use a validated CHECK constraint as proof, then set NOT NULL:

```sql
SET lock_timeout = '2s';
ALTER TABLE orders
  ADD CONSTRAINT orders_customer_id_not_null CHECK (customer_id IS NOT NULL) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT orders_customer_id_not_null;
ALTER TABLE orders ALTER COLUMN customer_id SET NOT NULL;
ALTER TABLE orders DROP CONSTRAINT orders_customer_id_not_null;
```

When a valid CHECK constraint proves that no NULLs exist, `SET NOT NULL` can skip its table scan. Drop the temporary CHECK only after the NOT NULL constraint is in place.

## 3. UNIQUE and PRIMARY KEY constraints

```sql
-- Migration 1: build the index without blocking writes (outside a transaction)
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS uq_users_email_lower
  ON users (lower(email));

-- Migration 2: attach the already-built index; brief ACCESS EXCLUSIVE lock
SET lock_timeout = '2s';
ALTER TABLE users
  ADD CONSTRAINT uq_users_email_lower UNIQUE USING INDEX uq_users_email_lower;
```

If migration 1 leaves an INVALID index, drop it concurrently and retry before migration 2.

## 4. Column type change: expand, migrate, contract

Example: change `events.id` from `INTEGER` to `BIGINT` or a text column to a richer type.

Note: binary-coercible widenings such as `varchar(50)` to `varchar(100)` or `text` may avoid a heap rewrite, but still take ACCESS EXCLUSIVE and may rebuild indexes. Review those casts with a short `lock_timeout`; use the full expand-and-contract pattern below for real rewrites such as `integer` to `bigint`.

1. **Expand**
   - Add a new nullable column with the target type.
   - Start dual-writing both columns in application code.
2. **Migrate data**
   - Backfill in small batches ordered by primary key or `ctid`, committing each batch. Throttle or pause if replication lag grows.
   - Add a trigger only if dual-writes cannot cover older writers; remove it after rollout.
   - Add a CHECK constraint `NOT VALID` that verifies old and new values agree, then `VALIDATE CONSTRAINT`. Stop when the validation passes and no mismatches remain.
3. **Switch reads**
   - Deploy code that reads the new column.
   - Keep dual-writing during the observation window.
4. **Contract** (separate later migration)
   - Stop writing the old column and ship that release.
   - Drop the old column with a short `lock_timeout`, then clean up triggers and constraints.

Rollback plan: before the contract step, the old column still holds the data, so reverting the application release is safe. After contract, rollback requires restoring the old column from a backup or a second expand-and-migrate.

## 5. Volatile default on a new column

Avoid this in-place rewrite:

```sql
-- BAD: rewrites every existing row
ALTER TABLE sessions ADD COLUMN token UUID DEFAULT gen_random_uuid();
```

Use separate steps:

```sql
-- 1. Expand: metadata-only
SET lock_timeout = '2s';
ALTER TABLE sessions ADD COLUMN token UUID;

-- 2. Deploy code that writes tokens for new rows.

-- 3. Backfill existing rows in batches (application job or script), not in one transaction.

-- 4. Once backfilled, set the default and NOT NULL in a later migration.
SET lock_timeout = '2s';
ALTER TABLE sessions ALTER COLUMN token SET DEFAULT gen_random_uuid();
ALTER TABLE sessions ALTER COLUMN token SET NOT NULL;
```

For `SET NOT NULL` on PostgreSQL 14 through 17, validate a `CHECK (token IS NOT NULL)` constraint first, then set NOT NULL and drop the temporary CHECK; the planner can use that proof to skip the scan. On PostgreSQL 18+, you can add `NOT NULL` as a table constraint with `NOT VALID` and validate it separately (see section 2).

## 6. Dropping or renaming a column

1. Ship a release that stops reading and writing the column.
2. Wait at least one full deployment and rollback window.
3. Drop (or rename) the column in a later migration with a short `lock_timeout`.

For a rename, prefer expand-and-contract: add the new column, dual-write, backfill, switch reads, then remove the old column. A direct `RENAME COLUMN` breaks every running instance of the previous release.

## 7. Batching backfills

- Select a bounded batch, for example 1,000 to 10,000 rows, ordered by primary key.
- Update only rows that still need it and commit each batch.
- Sleep briefly between batches and monitor replication lag, lock waits, and transaction duration.
- Make the job resumable; store the last processed key or query by a deterministic predicate.
- Never run a single unbounded `UPDATE` over a large table during peak traffic.

## 8. Rollback verification

For migrations with a real down script, verify idempotency on an ephemeral local database with the user's approval:

```bash
bash scripts/verify_rollback.sh path/to/up.sql path/to/down.sql
```

The script refuses non-local hosts, creates a uniquely named local database, runs up, down, and up again, and drops the database on exit. It requires `psql`.


## 9. Destructive drops, TRUNCATE, and unbounded writes

- **DROP TABLE (PG009):** stop reading and writing the table in an earlier release, archive or back up the data, wait at least one deployment and rollback window, then drop it in a dedicated migration with `SET lock_timeout = '2s';`. Prefer renaming to an archive schema before deletion if storage policy allows.
- **TRUNCATE (PG010):** prefer a batched `DELETE` with a deterministic predicate, committing between batches and throttling for replication lag. If truncation is required, schedule a maintenance window, verify a backup, and set `lock_timeout`.
- **UPDATE/DELETE without WHERE (PG011):**

```sql
-- Instead of: UPDATE accounts SET frozen = true;
-- Process primary-key ranges in separate transactions.
UPDATE accounts
SET frozen = true
WHERE id BETWEEN 100000 AND 109999
  AND frozen IS DISTINCT FROM true;
```

  Add a matching index on the range column if needed, monitor replication lag and lock waits, and make the job resumable.

## 10. REINDEX and VACUUM FULL / CLUSTER

- Use `REINDEX INDEX CONCURRENTLY idx_name;` or `REINDEX TABLE CONCURRENTLY table_name;` outside a transaction block. `REINDEX` and `REINDEX CONCURRENTLY` cannot run inside a transaction when concurrent mode is requested.
- For bloat, prefer plain `VACUUM` or an online rewrite tool such as `pg_repack`. If `VACUUM FULL` or `CLUSTER` is unavoidable, schedule a maintenance window with a short `lock_timeout`, monitor active queries, and budget for double disk space.

## 11. SERIAL and stored generated columns on existing tables

Avoid `ADD COLUMN id SERIAL` or `ADD COLUMN x int GENERATED ALWAYS AS (...) STORED` on a large table: both rewrite the table under ACCESS EXCLUSIVE.

```sql
-- Expand
ALTER TABLE events ADD COLUMN seq BIGINT;
CREATE SEQUENCE IF NOT EXISTS events_seq_seq OWNED BY events.seq;

-- Backfill in batches, then set the default separately (non-volatile default is metadata-only on PG11+).
ALTER TABLE events ALTER COLUMN seq SET DEFAULT nextval('events_seq_seq');

-- For computed values, write them from application code or a batched job;
-- add NOT NULL only after a validated CHECK proves no NULLs remain.
```
