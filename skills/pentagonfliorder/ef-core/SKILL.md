---
name: ef-core
description: "Production Entity Framework Core engineering covering `AsNoTracking()` read projections, `AsSplitQuery()` cartesian-explosion prevention, `IsRowVersion()` optimistic concurrency, and `ExecuteUpdateAsync` bulk ops."
license: MIT
metadata:
  category: "NET Data Access & ORM"
  version: "2.4.0"
---

# EF Core

Production Entity Framework Core engineering covering `AsNoTracking()` read projections, `AsSplitQuery()` cartesian-explosion prevention, `IsRowVersion()` optimistic concurrency, and `ExecuteUpdateAsync` bulk ops.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-ef-core.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/ef-core/scripts/check-ef-core.mjs --json || node "$HOME/.agents/skills/ef-core/scripts/check-ef-core.mjs" --json || node "%USERPROFILE%/.agents/skills/ef-core/scripts/check-ef-core.mjs" --json || node .claude/skills/ef-core/scripts/check-ef-core.mjs --json || node .cursor/skills/ef-core/scripts/check-ef-core.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/ef-core/scripts/check-ef-core.mjs`, `.claude/skills/ef-core/scripts/check-ef-core.mjs`, `.cursor/skills/ef-core/scripts/check-ef-core.mjs` and global `-g` installs at `~/.agents/skills/ef-core/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Eliminating EF Core change-tracker memory bloat and cartesian join explosions on multi-collection `Include` queries
- Implementing optimistic concurrency control with `IsRowVersion()` and deterministic `DbUpdateConcurrencyException` handling
- Accelerating hot read endpoints using `AsNoTracking()`, explicit DTO `.Select(...)` projections, and `EF.CompileAsyncQuery`
- Running set-based bulk updates with `ExecuteUpdateAsync` and `CancellationToken` propagation across async DbContext pipelines

## Architecture & Implementation Rules

### 1. Read-Path Efficiency, Projection Discipline & Split Queries
- Default every read-only query to `.AsNoTracking()` and project directly into lean immutable records via `.Select(...)` so EF Core never allocates entity snapshots or pulls unused blob columns.
- Apply `.AsSplitQuery()` whenever eagerly loading two or more sibling collection navigations (`.Include(...)`) to prevent multiplicative cartesian-product result sets over the wire.
- Precompile hot-path parameterized lookups with `EF.CompileAsyncQuery` and pass `CancellationToken` through every `FirstOrDefaultAsync`, `ToListAsync`, and `SaveChangesAsync` call.

### 2. Optimistic Concurrency, Set-Based Mutations & Migration Hygiene
- Configure concurrency tokens (`IsRowVersion()` or PostgreSQL `xmin` concurrency tokens) on contended aggregates and catch `DbUpdateConcurrencyException` to map conflicts to deterministic HTTP 409 outcomes.
- Use `ExecuteUpdateAsync` and `ExecuteDeleteAsync` for set-based batch mutations instead of loading thousands of tracked entities into memory just to flip a status column.
- Author explicit Fluent API configurations (`IEntityTypeConfiguration<T>`) with named indexes, `HasMaxLength`, and exact `HasPrecision(18, 4)` decimal scales rather than relying on conventions.

### 3. Reference Pattern (`src/Data/Repositories/OrderFulfillmentRepository.cs`)

```csharp
using Microsoft.EntityFrameworkCore;

namespace Commerce.Data.Repositories;

public sealed record OrderLineDto(Guid SkuId, int Quantity, decimal UnitPrice);
public sealed record OrderSummaryDto(
    Guid Id, string OrderNumber, string Status, decimal TotalAmount,
    byte[] RowVersion, IReadOnlyList<OrderLineDto> Lines);

public sealed class OrderFulfillmentRepository(CommerceDbContext db)
{
    public Task<OrderSummaryDto?> GetOrderSummaryAsync(Guid tenantId, Guid orderId, CancellationToken ct) =>
        db.Orders
            .AsNoTracking()
            .AsSplitQuery()
            .Where(o => o.TenantId == tenantId && o.Id == orderId)
            .Select(o => new OrderSummaryDto(
                o.Id,
                o.OrderNumber,
                o.Status,
                o.TotalAmount,
                o.RowVersion,
                o.Lines
                    .OrderBy(l => l.LineNumber)
                    .Select(l => new OrderLineDto(l.SkuId, l.Quantity, l.UnitPrice))
                    .ToList()))
            .FirstOrDefaultAsync(ct);

    public async Task<bool> TransitionStatusAsync(
        Guid tenantId, Guid orderId, byte[] expectedRowVersion, string nextStatus, CancellationToken ct)
    {
        var order = await db.Orders.FirstOrDefaultAsync(o => o.TenantId == tenantId && o.Id == orderId, ct);
        if (order is null) return false;

        db.Entry(order).Property(o => o.RowVersion).OriginalValue = expectedRowVersion;
        order.Status = nextStatus;
        order.UpdatedAtUtc = DateTimeOffset.UtcNow;
        try
        {
            await db.SaveChangesAsync(ct);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return false;
        }
    }

    public Task<int> ExpireStaleDraftsAsync(DateTimeOffset cutoffUtc, CancellationToken ct) =>
        db.Orders
            .Where(o => o.Status == "Draft" && o.CreatedAtUtc < cutoffUtc)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(o => o.Status, "Expired")
                    .SetProperty(o => o.UpdatedAtUtc, DateTimeOffset.UtcNow),
                ct);
}
```

## EF Core Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing EF Core modules, use the bundled read-only workspace inspector to inspect `Directory.Build.props`, `global.json`, target `*.cs` files, and EF Core architectural gates (`asNoTrackingSplitQueryAndDtoSelect`, `rowVersionOriginalValueAndConcurrencyCatch`, `setBasedExecuteUpdateAsync`, `noFromSqlRawInterpolatedInEfCoreHygiene`) before modifying files:

```console
node .agents/skills/ef-core/scripts/check-ef-core.mjs --json
```

*(If loaded from `.cursor/skills/ef-core` or `.claude/skills/ef-core`, run the corresponding `scripts/check-ef-core.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`efCore9ProjectConfigReady`, `targetFilesFound`, `asNoTrackingSplitQueryAndDtoSelect`, `rowVersionOriginalValueAndConcurrencyCatch`, `setBasedExecuteUpdateAsync`, `noFromSqlRawInterpolatedInEfCoreHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `efCore9ProjectConfigReady`, `targetFilesFound`, `asNoTrackingSplitQueryAndDtoSelect`, `rowVersionOriginalValueAndConcurrencyCatch`, `setBasedExecuteUpdateAsync`, or `noFromSqlRawInterpolatedInEfCoreHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved EF Core manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Review `DbContext` entity configurations, tracking defaults, concurrency tokens, and SQL query plans before modifying EF Core repositories. Run `node .agents/skills/ef-core/scripts/check-ef-core.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/ef-core/scripts/check-ef-core.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
