# EF Core — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Read queries use `.AsNoTracking()`, explicit DTO `.Select(...)` projections, and `.AsSplitQuery()` on multi-collection includes.
- [ ] Contended aggregates enforce `RowVersion` / `xmin` concurrency tokens with explicit `DbUpdateConcurrencyException` recovery.
- [ ] Bulk status transitions use `ExecuteUpdateAsync` with `CancellationToken` threaded end-to-end and zero shared `DbContext` concurrency.

## 2. Runtime & Reliability Verification

- [ ] Stale `expectedRowVersion` integration test triggers `DbUpdateConcurrencyException`, clears tracker state, and returns a clean conflict signal.
- [ ] Captured SQL logs for `GetOrderSummaryAsync` verify projected column lists and zero cartesian row multiplication.
- [ ] `dotnet ef migrations has-pending-model-changes` exits zero with zero unintended schema drift.
