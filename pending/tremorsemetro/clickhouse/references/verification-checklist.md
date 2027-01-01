# ClickHouse — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `ORDER BY` keys lead with low-cardinality filter dimensions followed by time bucket and tie-breaker columns.
- [ ] `PARTITION BY` uses coarse monthly boundaries (`toYYYYMM(...)`) and avoids high-cardinality partition expressions.
- [ ] Bounded string dimensions use `LowCardinality(String)` and numeric/timestamp columns declare appropriate `CODEC(...)` stacks.
- [ ] Materialized views write via explicit `TO target_table` syntax with paired `*State` and `*Merge` aggregate combinators.
- [ ] Query profiles enforce `max_memory_usage`, `max_execution_time`, and `max_bytes_to_read` cost bounds.

## 2. Runtime & Reliability Verification

- [ ] `EXPLAIN indexes = 1` on dashboard reads prunes >90% of granules for single-tenant 24-hour queries.
- [ ] Batched inserts into `raw_api_events` populate `hourly_api_metrics` accurately and `uniqExactMerge` matches raw `uniqExact` counts.
- [ ] `system.parts` confirms active part count stays stable during sustained ingestion with zero `Too many parts` errors.
