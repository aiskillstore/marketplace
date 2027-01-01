---
name: drizzle-sql-pro
description: "Production Drizzle ORM and PostgreSQL engineering covering strongly typed `pgTable` schemas, atomic `FOR UPDATE` balance transactions, covering indexes, and cursor-based keyset pagination."
license: MIT
metadata:
  category: "Type-Safe SQL & ORM"
  version: "2.4.0"
---

# Drizzle SQL Pro

Production Drizzle ORM and PostgreSQL engineering covering strongly typed `pgTable` schemas, atomic `FOR UPDATE` balance transactions, covering indexes, and cursor-based keyset pagination.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-drizzle-sql-pro.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --json || node "$HOME/.agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs" --json || node "%USERPROFILE%/.agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs" --json || node .claude/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --json || node .cursor/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs`, `.claude/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs`, `.cursor/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs` and global `-g` installs at `~/.agents/skills/drizzle-sql-pro/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Designing type-safe PostgreSQL schemas and composite indexes with Drizzle ORM `pgTable` definitions
- Implementing race-free financial ledger transfers using `db.transaction` and row-level `.for('update')` locks
- Replacing slow `OFFSET` queries with deterministic keyset cursor pagination in Drizzle query builders
- Preventing SQL injection and N+1 query explosions when combining Drizzle `sql` expressions with joins

## Architecture & Implementation Rules

### 1. Schema Precision, Parameterized SQL & Index-Aligned Queries
- Store monetary amounts as exact integer minor units (`bigint({ mode: 'bigint' })`) or fixed-scale `numeric` columns, never IEEE-754 floating-point `real`/`doublePrecision`.
- Define composite indexes directly in the `pgTable` third-argument callback matching every hot `WHERE` + `ORDER BY` predicate (`(tenantId, createdAt, id)`) for index-only keyset scans.
- Always pass dynamic values through Drizzle column helpers (`eq`, `and`, `lt`) or bound `sql` template parameters; never pass untrusted strings into `sql.raw()`.

### 2. Atomic Row-Locked Transactions & Deterministic Keyset Pagination
- Lock mutable parent rows in canonical deterministic order (`ORDER BY id ASC`) using `.for('update')` inside `db.transaction` before verifying balances to prevent deadlocks and double-spends.
- Implement pagination with `(createdAt, id)` tuple keyset filters (`lt` / `or`) fetching `limit + 1` rows to compute `hasMore` without full-table `COUNT(*)` or deep `OFFSET` scans.
- Constrain pool connections and statement timeouts (`statement_timeout`) at the `pg.Pool` layer so runaway analytical queries cannot starve transactional workloads.

### 3. Reference Pattern (`src/db/drizzleLedgerRepo.ts`)

```typescript
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { bigint, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id").notNull(),
  balanceCents: bigint("balance_cents", { mode: "bigint" }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: uuid("account_id").notNull().references(() => accounts.id),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    deltaCents: bigint("delta_cents", { mode: "bigint" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("idx_ledger_account_cursor").on(t.accountId, t.createdAt, t.id)],
);

export async function postAtomicDebit(
  db: NodePgDatabase, accountId: string, amountCents: bigint, idempotencyKey: string,
) {
  if (amountCents <= 0n) throw new Error("amountCents must be positive");
  return db.transaction(async (tx) => {
    const [acct] = await tx.select().from(accounts).where(eq(accounts.id, accountId)).for('update');
    if (!acct) throw new Error("Account not found");
    if (acct.balanceCents < amountCents) throw new Error("Insufficient funds");

    const [entry] = await tx
      .insert(ledgerEntries)
      .values({ accountId, idempotencyKey, deltaCents: -amountCents })
      .returning();
    const [updated] = await tx
      .update(accounts)
      .set({ balanceCents: sql`${accounts.balanceCents} - ${amountCents}`, updatedAt: new Date() })
      .where(eq(accounts.id, accountId))
      .returning();
    return { entry, balanceCents: updated.balanceCents };
  });
}

export async function listLedgerPage(
  db: NodePgDatabase,
  accountId: string,
  limit: number,
  cursor?: { readonly createdAt: Date; readonly id: string },
) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const cursorPredicate = cursor
    ? or(
        lt(ledgerEntries.createdAt, cursor.createdAt),
        and(eq(ledgerEntries.createdAt, cursor.createdAt), lt(ledgerEntries.id, cursor.id)),
      )
    : undefined;
  const rows = await db
    .select()
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.accountId, accountId), cursorPredicate))
    .orderBy(desc(ledgerEntries.createdAt), desc(ledgerEntries.id))
    .limit(safeLimit + 1);
  return { items: rows.slice(0, safeLimit), hasMore: rows.length > safeLimit };
}
```

## Drizzle SQL Pro Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Drizzle SQL Pro modules, use the bundled read-only workspace inspector to inspect `drizzle.config.ts`, `package.json`, `tsconfig.json`, target `*.ts` files, and Drizzle SQL Pro architectural gates (`pgTableBigIntAndCompositeCursorIndex`, `transactionalForUpdateRowLockAndBoundSql`, `compositeKeysetPaginationWithSafeLimit`, `noSqlRawStringInterpolationInDrizzleHygiene`) before modifying files:

```console
node .agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --json
```

*(If loaded from `.cursor/skills/drizzle-sql-pro` or `.claude/skills/drizzle-sql-pro`, run the corresponding `scripts/check-drizzle-sql-pro.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`drizzleOrmPackagesReady`, `targetFilesFound`, `pgTableBigIntAndCompositeCursorIndex`, `transactionalForUpdateRowLockAndBoundSql`, `compositeKeysetPaginationWithSafeLimit`, `noSqlRawStringInterpolationInDrizzleHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `drizzleOrmPackagesReady`, `targetFilesFound`, `pgTableBigIntAndCompositeCursorIndex`, `transactionalForUpdateRowLockAndBoundSql`, `compositeKeysetPaginationWithSafeLimit`, or `noSqlRawStringInterpolationInDrizzleHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Drizzle SQL Pro manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Drizzle `pgTable` definitions, composite index column order, and transaction lock discipline before writing query or migration changes. Run `node .agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/drizzle-sql-pro/scripts/check-drizzle-sql-pro.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
