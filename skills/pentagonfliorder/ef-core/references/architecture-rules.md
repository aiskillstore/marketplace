# EF Core — Detailed Architecture Guide (C# / Entity Framework Core 9, Compiled Queries, RowVersion Concurrency & Split Queries)

## 1. Read-Path Efficiency, Projection Discipline & Split Queries

- Default every read-only query to `.AsNoTracking()` and project directly into lean immutable records via `.Select(...)` so EF Core never allocates entity snapshots or pulls unused blob columns.
- Apply `.AsSplitQuery()` whenever eagerly loading two or more sibling collection navigations (`.Include(...)`) to prevent multiplicative cartesian-product result sets over the wire.
- Precompile hot-path parameterized lookups with `EF.CompileAsyncQuery` and pass `CancellationToken` through every `FirstOrDefaultAsync`, `ToListAsync`, and `SaveChangesAsync` call.
- Never share a single `DbContext` instance across concurrent tasks (`Task.WhenAll`); register `IDbContextFactory<TContext>` or scoped DI lifetimes per unit of work.
- Configure `QueryTrackingBehavior.NoTracking` as the context default for read-heavy APIs and opt into `.AsTracking()` explicitly on write paths.

## 2. Optimistic Concurrency, Set-Based Mutations & Migration Hygiene

- Configure concurrency tokens (`IsRowVersion()` or PostgreSQL `xmin` concurrency tokens) on contended aggregates and catch `DbUpdateConcurrencyException` to map conflicts to deterministic HTTP 409 outcomes.
- Use `ExecuteUpdateAsync` and `ExecuteDeleteAsync` for set-based batch mutations instead of loading thousands of tracked entities into memory just to flip a status column.
- Author explicit Fluent API configurations (`IEntityTypeConfiguration<T>`) with named indexes, `HasMaxLength`, and exact `HasPrecision(18, 4)` decimal scales rather than relying on conventions.
- Generate idempotent SQL migration bundles (`dotnet ef migrations bundle`) for CI/CD deployments instead of calling `Database.MigrateAsync()` inside web worker startup.
- Enable `LogTo` / OpenTelemetry EF Core instrumentation in staging to catch client-side evaluation warnings and N+1 lazy-loading traps.
