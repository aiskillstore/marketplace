# PlanetScale — Detailed Architecture Guide (JSON (Vitess VSchema) / Sharded Primary Vindexes, Sequence Tables & Non-Blocking DDL)

## 1. Shard-Key Colocation, Vindex Design & Sequence Tables

- Choose a single high-cardinality, immutable primary sharding key (`tenant_id`) shared across all core transactional tables (`tenants`, `users`, `orders`, `order_items`) using `xxhash` so joins and transactions execute single-shard with zero scatter-gather.
- Declare `consistent_lookup_unique` secondary vindexes backed by unsharded lookup tables (with `owner` pointing to the authoritative sharded table) so lookups by `email_sha256` or `order_id` resolve in O(1) directly to one shard.
- Replace per-shard MySQL `AUTO_INCREMENT` on sharded tables with a Vitess `auto_increment` sequence backed by an unsharded sequence table (or ULID/UUIDv7 application IDs) so IDs never collide across shards.
- Avoid cross-shard foreign keys and distributed two-phase commit (`TWOPC`) transactions on hot paths; enforce referential integrity within the co-located tenant shard and via application invariants.
- Keep every InnoDB table equipped with an explicit compact primary key (`BIGINT UNSIGNED` or `BINARY(16)` UUIDv7) because PlanetScale Online DDL (`VReplication`) requires a primary key or non-null unique key to stream shadow-table diffs.
- Inspect VTGate query plans via `EXPLAIN FORMAT=vexplain` (or PlanetScale Query Insights) and flag any hot query producing `Scatter` routes across all shards.
- Use `lookup` vindexes sparingly — every secondary lookup vindex adds an extra write to the lookup table on insert/update, so keep only lookup keys required by latency-sensitive point reads.

## 2. Branch-Based Deploy Requests, Online DDL & Safe Reverts

- Never run destructive `ALTER TABLE` directly on `main`; develop DDL on isolated PlanetScale development branches, open a Deploy Request, and verify the linter diff before applying.
- Follow expand-contract for column renames and type changes: add the new column in Deploy Request #1, dual-write and backfill in application code, then drop the deprecated column in Deploy Request #2 so Instant Revert stays viable.
- Keep long-running reporting and analytics queries routed to dedicated read-only replica connection strings (`@replica`) so analytical scans cannot saturate primary InnoDB buffer pools.
- Use PlanetScale's `boost` or query-plan insights alongside covering secondary InnoDB indexes to eliminate high `rows_examined / rows_returned` ratios before scaling cluster compute.
- Verify PlanetScale connection strings enforce TLS (`rejectUnauthorized: true`) and match the runtime driver (`@planetscale/database` HTTP driver for serverless edge vs pooled MySQL2 TCP for persistent Node/Go services).
- Monitor `VReplication` lag during online schema migrations and schedule multi-terabyte DDL migrations during low-write windows even though writes remain non-blocking.
- Keep `vschema.json` under Git version control and validate it with `vtctldclient ValidateVSchema` in CI before promoting sharding changes.
