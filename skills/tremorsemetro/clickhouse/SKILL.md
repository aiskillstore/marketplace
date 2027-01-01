---
name: clickhouse
description: "Production ClickHouse columnar OLAP engineering covering low-to-high cardinality `ORDER BY` primary keys, compression codecs, `LowCardinality` dictionary encoding, TTL lifecycle, and incremental materialized views."
license: MIT
metadata:
  category: "Analytics And OLAP Warehouses"
  version: "2.4.0"
---

# ClickHouse

Production ClickHouse columnar OLAP engineering covering low-to-high cardinality `ORDER BY` primary keys, compression codecs, `LowCardinality` dictionary encoding, TTL lifecycle, and incremental materialized views.

## When to Use

Apply this skill when working on tasks involving:

- Designing `MergeTree` / `ReplacingMergeTree` table schemas with optimal `PARTITION BY` and `ORDER BY` primary keys
- Accelerating real-time dashboards using `AggregatingMergeTree` tables and incremental `MATERIALIZED VIEW` pipelines
- Tuning column compression with `LowCardinality(String)`, `Delta`/`DoubleDelta`, `Gorilla`, and `ZSTD` codecs
- Avoiding part-explosion (`Too many parts`) through batched async inserts and coarse monthly partitioning
- Deduplicating mutable entity rows safely with `ReplacingMergeTree(version_col)` and bounded `FINAL` usage
- Profiling read granules, marks, and memory consumption via `system.query_log` and `EXPLAIN indexes = 1`

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-clickhouse.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/clickhouse/scripts/check-clickhouse.mjs --json || node .claude/skills/clickhouse/scripts/check-clickhouse.mjs --json || node .cursor/skills/clickhouse/scripts/check-clickhouse.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/clickhouse/scripts/check-clickhouse.mjs`, `.claude/skills/clickhouse/scripts/check-clickhouse.mjs`, or `.cursor/skills/clickhouse/scripts/check-clickhouse.mjs`.)*

## Architecture & Implementation Rules

### 1. MergeTree Ordering Keys, Coarse Partitioning & Column Codecs
- Order `ORDER BY` columns from lowest-to-highest cardinality aligned with the most frequent equality filters first (`(tenant_id, event_type, toStartOfHour(event_time), event_id)`) so sparse primary-index granule skipping prunes >95% of parts.
- Keep `PARTITION BY` coarse (typically `toYYYYMM(event_time)`, targeting 10-100 active partitions per table) — never partition by high-cardinality `user_id` or `toYYYYMMDDhh` which causes part explosion.
- Wrap bounded string dimensions (<10,000 distinct values per part) in `LowCardinality(String)` and avoid `Nullable(...)` columns unless nullness is semantically distinct from empty/zero defaults, because null bitmaps inflate scan I/O.
- Pair monotonic timestamps and counters with `CODEC(DoubleDelta, ZSTD(1))` and floating-point telemetry with `CODEC(Gorilla, ZSTD(1))` to shrink disk footprint and accelerate sequential decompression.

### 2. Incremental Materialized Views & Aggregate State Hygiene
- Always create materialized views with explicit `TO target_table` syntax targeting a separately versioned `AggregatingMergeTree` or `SummingMergeTree` table rather than anonymous hidden inner tables.
- Store intermediate rollup states using `AggregateFunction(...)` columns populated via `*State` combinators (`uniqExactState`, `quantilesTDigestState`, `sumState`) and query them with matching `*Merge` combinators.
- Never assume `ReplacingMergeTree` deduplicates immediately on write; background merges are asynchronous, so deduplicate deterministically at read time via `argMax(col, version)` or scoped `FINAL`.
- Enforce per-user query guardrails (`max_memory_usage`, `max_execution_time`, `max_bytes_to_read`) in ClickHouse profiles so an ad-hoc dashboard filter cannot OOM a shared OLAP node.

### 3. Reference Pattern (`db/clickhouse/events_rollup.sql`)

```sql
-- 1. Raw telemetry table with low-to-high cardinality primary key and codecs
CREATE TABLE IF NOT EXISTS analytics.raw_api_events (
  tenant_id     LowCardinality(String),
  route_key     LowCardinality(String),
  status_class  LowCardinality(String),
  event_time    DateTime64(3, 'UTC') CODEC(DoubleDelta, ZSTD(1)),
  event_id      UUID                 CODEC(ZSTD(1)),
  actor_hash    UInt64               CODEC(ZSTD(1)),
  latency_ms    Float32              CODEC(Gorilla, ZSTD(1)),
  payload_bytes UInt32               CODEC(T64, ZSTD(1))
)
ENGINE = MergeTree()
PARTITION BY toYYYYMM(event_time)
ORDER BY (tenant_id, route_key, toStartOfHour(event_time), event_id)
TTL toDateTime(event_time) + INTERVAL 90 DAY DELETE
SETTINGS index_granularity = 8192, ttl_only_drop_parts = 1;

-- 2. Target hourly rollup table storing mergeable aggregate states
CREATE TABLE IF NOT EXISTS analytics.hourly_api_metrics (
  tenant_id       LowCardinality(String),
  route_key       LowCardinality(String),
  bucket_hour     DateTime('UTC') CODEC(DoubleDelta, ZSTD(1)),
  request_count   SimpleAggregateFunction(sum, UInt64),
  error_count     SimpleAggregateFunction(sum, UInt64),
  unique_actors   AggregateFunction(uniqExact, UInt64),
  latency_quant   AggregateFunction(quantilesTDigest(0.95, 0.99), Float32)
)
ENGINE = AggregatingMergeTree()
PARTITION BY toYYYYMM(bucket_hour)
ORDER BY (tenant_id, route_key, bucket_hour)
TTL bucket_hour + INTERVAL 365 DAY DELETE
SETTINGS index_granularity = 8192;

-- 3. Incremental materialized view writing into explicit target table
CREATE MATERIALIZED VIEW IF NOT EXISTS analytics.mv_raw_to_hourly_api_metrics
TO analytics.hourly_api_metrics
AS
SELECT
  tenant_id,
  route_key,
  toStartOfHour(event_time)                                AS bucket_hour,
  count()                                                  AS request_count,
  countIf(status_class = '5xx')                            AS error_count,
  uniqExactState(actor_hash)                               AS unique_actors,
  quantilesTDigestState(0.95, 0.99)(latency_ms)            AS latency_quant
FROM analytics.raw_api_events
GROUP BY tenant_id, route_key, bucket_hour;

-- 4. Dashboard read merging pre-aggregated hourly states
SELECT
  route_key,
  sum(request_count)                                       AS total_requests,
  sum(error_count)                                         AS total_5xx,
  uniqExactMerge(unique_actors)                            AS distinct_actors,
  quantilesTDigestMerge(0.95, 0.99)(latency_quant)         AS p95_p99_ms
FROM analytics.hourly_api_metrics
WHERE tenant_id = {tenant_id:String}
  AND bucket_hour >= now('UTC') - INTERVAL 24 HOUR
GROUP BY route_key
ORDER BY total_requests DESC
LIMIT 50;
```

## ClickHouse Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing ClickHouse modules, use the bundled read-only workspace inspector to inspect `db/clickhouse/events_rollup.sql`, `schema.sql`, `package.json`, target `*.sql` files, and ClickHouse architectural gates (`lowCardinalityCodecsAndCoarseMonthlyPartition`, `aggregatingMergeTreeAndExplicitToMv`, `stateAndMergeCombinatorPairs`, `noHighCardinalityDailyOrUuidPartitionByInClickHouseHygiene`) before modifying files:

```console
node .agents/skills/clickhouse/scripts/check-clickhouse.mjs --json
```

*(If loaded from `.cursor/skills/clickhouse` or `.claude/skills/clickhouse`, run the corresponding `scripts/check-clickhouse.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`clickhouseSqlSchemaReady`, `targetFilesFound`, `lowCardinalityCodecsAndCoarseMonthlyPartition`, `aggregatingMergeTreeAndExplicitToMv`, `stateAndMergeCombinatorPairs`, `noHighCardinalityDailyOrUuidPartitionByInClickHouseHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `clickhouseSqlSchemaReady`, `targetFilesFound`, `lowCardinalityCodecsAndCoarseMonthlyPartition`, `aggregatingMergeTreeAndExplicitToMv`, `stateAndMergeCombinatorPairs`, or `noHighCardinalityDailyOrUuidPartitionByInClickHouseHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved ClickHouse manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `system.parts`, existing `ORDER BY` primary keys, and `EXPLAIN indexes = 1` granule pruning ratios before altering ClickHouse tables or materialized views. Run `node .agents/skills/clickhouse/scripts/check-clickhouse.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/clickhouse/scripts/check-clickhouse.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
