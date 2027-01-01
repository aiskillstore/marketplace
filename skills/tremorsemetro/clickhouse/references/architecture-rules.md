# ClickHouse — Detailed Architecture Guide (ClickHouse SQL / MergeTree Ordering Keys, Codecs & AggregatingMergeTree MVs)

## 1. MergeTree Ordering Keys, Coarse Partitioning & Column Codecs

- Order `ORDER BY` columns from lowest-to-highest cardinality aligned with the most frequent equality filters first (`(tenant_id, event_type, toStartOfHour(event_time), event_id)`) so sparse primary-index granule skipping prunes >95% of parts.
- Keep `PARTITION BY` coarse (typically `toYYYYMM(event_time)`, targeting 10-100 active partitions per table) — never partition by high-cardinality `user_id` or `toYYYYMMDDhh` which causes part explosion.
- Wrap bounded string dimensions (<10,000 distinct values per part) in `LowCardinality(String)` and avoid `Nullable(...)` columns unless nullness is semantically distinct from empty/zero defaults, because null bitmaps inflate scan I/O.
- Pair monotonic timestamps and counters with `CODEC(DoubleDelta, ZSTD(1))` and floating-point telemetry with `CODEC(Gorilla, ZSTD(1))` to shrink disk footprint and accelerate sequential decompression.
- Batch writes to 10,000-100,000 rows per `INSERT` (or enable `async_insert = 1` with `wait_for_async_insert = 1`) and never issue single-row synchronous inserts or frequent `ALTER TABLE ... UPDATE` mutations.
- Attach table-level `TTL event_time + INTERVAL 90 DAY DELETE` (or tiered cold storage `TO VOLUME 'cold'`) with `ttl_only_drop_parts = 1` so expired monthly partitions drop instantaneously without rewrite amplification.
- Verify index pruning with `EXPLAIN indexes = 1 SELECT ...` and inspect `selected_granules / total_granules` before adding secondary skipping indexes (`minmax`, `bloom_filter`).

## 2. Incremental Materialized Views & Aggregate State Hygiene

- Always create materialized views with explicit `TO target_table` syntax targeting a separately versioned `AggregatingMergeTree` or `SummingMergeTree` table rather than anonymous hidden inner tables.
- Store intermediate rollup states using `AggregateFunction(...)` columns populated via `*State` combinators (`uniqExactState`, `quantilesTDigestState`, `sumState`) and query them with matching `*Merge` combinators.
- Never assume `ReplacingMergeTree` deduplicates immediately on write; background merges are asynchronous, so deduplicate deterministically at read time via `argMax(col, version)` or scoped `FINAL`.
- Enforce per-user query guardrails (`max_memory_usage`, `max_execution_time`, `max_bytes_to_read`) in ClickHouse profiles so an ad-hoc dashboard filter cannot OOM a shared OLAP node.
- Keep materialized view `SELECT` queries strictly single-table streaming transforms; avoid `JOIN`s inside `MATERIALIZED VIEW` definitions because triggers only fire on inserts into the left-hand source table.
- Use `EXPLAIN PIPELINE` and `system.query_log` (`read_bytes`, `memory_usage`, `ProfileEvents['SelectedMarks']`) to validate latency SLAs after schema or projection changes.
- Prefer `ReplicatedMergeTree` / `SharedMergeTree` in clustered deployments and validate DDL across replicas using `ON CLUSTER` or Keeper-backed replicated database engines.
