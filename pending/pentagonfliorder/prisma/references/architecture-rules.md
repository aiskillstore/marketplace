# Prisma — Detailed Architecture Guide (Prisma 6 Schema / PostgreSQL Typed Client, Pooled Direct URLs & Optimistic Locking)

## 1. Schema Precision, Pool Separation & Tenant-First Indexing

- Declare both `url = env("DATABASE_URL")` for transaction-pooled runtime queries and `directUrl = env("DIRECT_URL")` so `prisma migrate deploy` runs advisory locks directly against the primary.
- Map every model and column to explicit PostgreSQL snake_case identifiers via `@@map` and `@map`, keeping TypeScript camelCase ergonomics without quoting mixed-case identifiers in SQL.
- Lead every multi-tenant composite `@@index` and `@@unique` constraint with `organizationId` so index range scans stay tenant-isolated and satisfy keyset sorting (`createdAt(sort: Desc)`).
- Represent monetary amounts exclusively with `Decimal @db.Decimal(19, 4)` (or integer minor units) and declare explicit `onDelete: Restrict` on ledger relations to prevent silent cascading financial erasure.
- Reuse a single `PrismaClient` singleton across hot module reloads via `globalThis` in development and attach an explicit `PrismaPg` or PgBouncer connection limit in serverless workers to prevent `P2024` pool exhaustion.
- Prefer `prisma migrate deploy` inside CI/CD release jobs and never run `prisma db push` or `prisma migrate reset` against staging or production databases.
- Wrap high-table-size index creation in custom SQL migration files using `CREATE INDEX CONCURRENTLY` outside an implicit transaction block so writes remain unblocked during deployment.

## 2. Projection Discipline, Optimistic Concurrency & Transaction Budgets

- Always pass explicit `select` or tightly scoped `include` shapes on API read paths so wide JSONB blobs, credential hashes, or audit payloads never leak over the wire.
- Avoid unbounded `skip`/`take` offset pagination on growing tables; paginate via stable composite cursors (`id` + `createdAt`) aligned with a covering `@@index`.
- Keep interactive `$transaction(async (tx) => ..., { maxWait: 2000, timeout: 5000, isolationLevel: 'Serializable' })` free of outbound HTTP calls, retries on `P2034` write conflicts, and bounded in wall-clock duration.
- Guard concurrent balance or status mutations with an integer `version` field checked in `updateMany({ where: { id, version } })` and translate zero-row updates into explicit conflict errors.
- Inspect generated SQL under `log: [{ emit: 'event', level: 'query' }]` in integration tests and fail CI if request query counts regress due to accidental per-row relation fetches.
- Map `Prisma.PrismaClientKnownRequestError` codes explicitly (`P2002` unique violation -> 409 Conflict, `P2025` missing record -> 404 Not Found, `P2003` foreign key violation -> 422 Unprocessable Entity).
- Use `prisma/sql` TypedSQL queries for complex window functions or CTE rollups rather than stitching unsafe raw strings with `$queryRawUnsafe`.
