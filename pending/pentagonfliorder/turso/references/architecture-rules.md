# Turso — Detailed Architecture Guide (TypeScript / @libsql/client Embedded Replicas, Read-Your-Writes Sync & Atomic Batches)

## 1. Embedded Replica Topology, Sync Hygiene & Encryption

- For low-latency container/VM workloads, bind `url` to a local disk file (`file:data/turso-replica.db`) paired with `syncUrl: 'libsql://...'`, `authToken`, and a bounded `syncInterval` (e.g., 60s), calling `await client.sync()` once during boot before serving traffic.
- In ephemeral stateless edge isolates without persistent local disks, connect directly to `libsql://` (or `https://`) via Hrana and minimize RTTs by grouping queries into `client.batch(...)`.
- Guarantee read-your-writes on critical flows by syncing the embedded replica immediately after cross-node writes (or comparing returned `frame_no` watermarks from `sync()`).
- Enable local-at-rest encryption (`encryptionKey` sourced from secrets manager) whenever embedded replica files reside on shared or ephemeral host volumes.
- Never share the same local embedded replica file path across two separate OS processes concurrently; assign one replica file per worker process or serialize access cleanly.
- Rotate Turso group and database-scoped JWT auth tokens on schedule and scope read-only analytics workers strictly to `read-only` tokens.
- Call `client.close()` during `SIGTERM` graceful shutdown hooks after draining in-flight requests so local WAL frames flush cleanly.

## 2. Atomic Write Batches, Parameterization & Transaction Cleanup

- Pass all dynamic inputs exclusively via positional or named `args` placeholders (`?` or `:name`); never interpolate user values into `sql` strings.
- Prefer `client.batch(statements, 'write')` for multi-statement mutations that do not depend on intermediate application logic, completing an entire atomic transaction in one network round-trip to the primary.
- When interactive read-modify-write logic is required, wrap `const tx = await client.transaction('write')` in `try / catch / finally`, explicitly rolling back on errors and closing `tx` in `finally` to avoid leaked primary write locks.
- Keep `PRAGMA foreign_keys = ON;` enforced and structure schema migrations via idempotent, forward-only SQL scripts applied against the Turso primary before rolling out new replica consumers.
- Use Turso's database-per-tenant architecture with shared schema groups when strong physical isolation and independent point-in-time recovery (PITR) per customer are required.
- Bound every `SELECT` with explicit `LIMIT` and covering composite indexes because embedded replicas execute SQLite B-tree lookups directly on local NVMe/SSD.
- Inspect `result.rowsAffected` and `result.lastInsertRowid` after batched writes to detect stale optimistic-lock versions deterministically.
