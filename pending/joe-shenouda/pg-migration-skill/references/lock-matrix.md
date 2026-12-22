# PostgreSQL DDL lock matrix

This reference supports PG001 through PG015 and targets PostgreSQL 14 through 18. Lock levels describe the strongest lock taken on the altered table unless noted. Always confirm behavior for your PostgreSQL version and workload.

## Quick matrix

| Operation | Strongest table lock | Blocks | Typical duration / notes |
| --- | --- | --- | --- |
| `CREATE INDEX` | SHARE | INSERT, UPDATE, DELETE, DDL; SELECT still runs | Holds until the whole build commits. Also waits for transactions with older snapshots. |
| `CREATE INDEX CONCURRENTLY` | SHARE UPDATE EXCLUSIVE | Other DDL, VACUUM, ANALYZE, and concurrent index builds; DML still runs | Two table scans and multiple waits. Cannot run inside a transaction block. May leave an INVALID index on failure. |
| `DROP INDEX` | ACCESS EXCLUSIVE | All reads and writes on the table | Brief, but waits behind any long query and then blocks every new query behind it. |
| `DROP INDEX CONCURRENTLY` | SHARE UPDATE EXCLUSIVE | Other DDL and maintenance; DML still runs | Cannot run inside a transaction block, cannot use CASCADE, and cannot drop an index that backs a constraint. |
| `ALTER TABLE` (general) | ACCESS EXCLUSIVE | All reads and writes | Most subcommands take the lock briefly; validation, rewrites, and scans can hold it for a long time. |
| `ADD COLUMN` with no default or a non-volatile default (PG11+) | ACCESS EXCLUSIVE | All reads and writes | Metadata-only in recent versions, so usually brief. |
| `ADD COLUMN ... DEFAULT <volatile>` | ACCESS EXCLUSIVE | All reads and writes | Rewrites every row and rebuilds indexes; long outage risk. |
| `ALTER COLUMN ... TYPE` | ACCESS EXCLUSIVE | All reads and writes | Normally rewrites the heap and rebuilds indexes. Binary-coercible changes may avoid a heap rewrite (and sometimes index rebuilds), but still take the lock and require rewrite review. |
| `ADD CHECK ... NOT VALID` | ACCESS EXCLUSIVE | All reads and writes | Brief: adds the constraint without scanning existing rows. |
| `ADD FOREIGN KEY ... NOT VALID` | SHARE ROW EXCLUSIVE | INSERT, UPDATE, DELETE, and conflicting DDL; SELECT still runs | Brief: adds the constraint without scanning existing rows, but still blocks writes. |
| `ADD CHECK` without `NOT VALID` | ACCESS EXCLUSIVE | All reads and writes | Validates every existing row while holding the lock. |
| `ADD FOREIGN KEY` without `NOT VALID` | SHARE ROW EXCLUSIVE | Writes and conflicting DDL; also takes ROW SHARE on the referenced table | Validates every existing row while holding the lock. |
| `ADD CONSTRAINT ... NOT NULL ... NOT VALID` (PG18+) | ACCESS EXCLUSIVE | All reads and writes | Brief on PG18+: adds the not-null constraint without scanning existing rows. Validate separately. |
| `SET NOT NULL` (PG14-17, no validating CHECK) | ACCESS EXCLUSIVE | All reads and writes | Scans the whole table unless a valid `CHECK (col IS NOT NULL)` constraint proves no NULLs can exist. |
| `ADD UNIQUE / PRIMARY KEY` | ACCESS EXCLUSIVE | All reads and writes | Builds the backing index in place. Prefer `CREATE UNIQUE INDEX CONCURRENTLY` then `USING INDEX`. |
| `VALIDATE CONSTRAINT` | SHARE UPDATE EXCLUSIVE | Other DDL and maintenance; DML still runs | Scans the table without blocking writes. Takes ROW SHARE on a referenced table for a FK. |
| `DROP COLUMN` / `RENAME COLUMN` / `RENAME TO` | ACCESS EXCLUSIVE | All reads and writes | Metadata-only but breaks application versions that still reference the old name. |
| `DROP TABLE` | ACCESS EXCLUSIVE | All reads and writes; dependent objects | Irreversible data loss; breaks running code that still references the table. |
| `TRUNCATE` | ACCESS EXCLUSIVE | All reads and writes | Fast but irreversible without a backup; not easily batched or throttled. |
| `UPDATE` / `DELETE` without `WHERE` | ROW EXCLUSIVE (plus row locks until commit) | Concurrent writes to the same rows | Full-table write in one transaction; long locks, WAL spikes, and replication lag. |
| `ADD COLUMN ... NOT NULL` without `DEFAULT` | ACCESS EXCLUSIVE | All reads and writes | Fails immediately on any non-empty table; add nullable, backfill, then set NOT NULL. |
| `REINDEX` (non-concurrent) | SHARE / ACCESS EXCLUSIVE depending on form | Writes; some forms also block reads using the index | Rebuilds the index in place. Use `REINDEX INDEX/TABLE ... CONCURRENTLY` outside a transaction. |
| `VACUUM FULL` / `CLUSTER` | ACCESS EXCLUSIVE | All reads and writes | Rewrites the entire table and holds the lock for the whole run. |
| `SET lock_timeout` | None on tables | Nothing | Makes a blocked DDL statement fail after the given interval instead of waiting indefinitely. |

## Why lock_timeout prevents an outage

An ACCESS EXCLUSIVE request waits behind any running query that touches the table. While it waits, every new query that arrives also queues behind it, including plain SELECTs. A one-minute analytics query can therefore turn a one-millisecond DDL statement into a one-minute outage.

`SET lock_timeout = '2s'` makes the DDL fail fast if it cannot get the lock. The migration runner can then retry during a quiet window. Pair it with `SET statement_timeout` so the DDL cannot run indefinitely after acquiring the lock.

## Transaction interaction

- Inside an explicit transaction, every lock is held until COMMIT or ROLLBACK. Split long operations into separate migrations.
- `CREATE INDEX CONCURRENTLY` and `DROP INDEX CONCURRENTLY` cannot run inside a transaction block. Many migration tools wrap each file in a transaction by default, so disable that for these statements or run them in a separate migration.
- `SET LOCAL lock_timeout` lasts only until the end of the current transaction; plain `SET lock_timeout` lasts for the session.

## Lock queue checklist

1. Check `pg_stat_activity` for long-running transactions and idle-in-transaction sessions before changing tables.
2. Set `lock_timeout` and `statement_timeout` explicitly in the migration.
3. Use concurrent index operations outside transactions.
4. Split validation and backfills into separate, resumable steps.
5. Prefer expand-and-contract over in-place type changes, drops, and renames.
