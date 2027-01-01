# PlanetScale — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `vschema.json` parses cleanly and co-locates all tenant-scoped tables under a shared `tenant_xxhash` primary vindex.
- [ ] Secondary lookup vindexes use `consistent_lookup_unique` with explicit `owner` bindings to prevent stale lookup drift.
- [ ] Sharded tables requiring monotonic numeric IDs bind `auto_increment` to dedicated unsharded Vitess sequence tables.
- [ ] Every MySQL table declares an explicit InnoDB primary key required for non-blocking Online DDL (`VReplication`).
- [ ] Production schema changes flow exclusively through PlanetScale branches and expand-contract Deploy Requests.

## 2. Runtime & Reliability Verification

- [ ] `EXPLAIN FORMAT=vexplain` confirms tenant joins between `orders` and `order_items` route to a single shard (`EqualUnique`) with zero `Scatter` plans.
- [ ] Point lookups by `email_sha256` and `order_id` resolve through lookup vindexes without full-keyspace fan-out.
- [ ] Deploy Request dry-run lint passes with zero unindexed foreign-key warnings or destructive data-loss flags.
