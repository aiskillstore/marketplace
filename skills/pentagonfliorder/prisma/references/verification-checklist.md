# Prisma — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Datasource configures separate pooled `url` and unpooled `directUrl` environment variables for PostgreSQL migrations.
- [ ] Every model declares explicit `@@map` / `@map` snake_case database identifiers and `@db.*` native column types.
- [ ] All multi-tenant composite `@@index` and `@@unique` keys begin with `organizationId` to match query predicates.
- [ ] Monetary columns use `@db.Decimal(19, 4)` (never floating-point `Float`) and critical parent relations specify `onDelete: Restrict`.
- [ ] No query call sites use `$queryRawUnsafe` or unvalidated dynamic column interpolation.

## 2. Runtime & Reliability Verification

- [ ] `npx prisma validate` and `npx prisma migrate diff` succeed cleanly with zero schema drift or destructive drops.
- [ ] Integration test proves concurrent account updates on the same `version` trigger an optimistic-lock conflict rather than lost writes.
- [ ] Query-event telemetry confirms list endpoints execute bounded queries with `EXPLAIN ANALYZE` hitting composite tenant indexes.
