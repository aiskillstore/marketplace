---
name: pg-migration-skill
description: Audit, rewrite, and verify PostgreSQL schema migrations for zero-downtime safety. Use when asked to create, review, refactor, or validate SQL, Prisma, Drizzle, Alembic, or Rails migrations, or when modifying production database tables, indexes, constraints, or columns.
---

# PostgreSQL Zero-Downtime Migration Workflow

Follow this exact 4-step procedure whenever creating or reviewing a PostgreSQL migration. Never skip the deterministic script audit.

## Step 1: Run Deterministic Lock Hazard Analysis

Do not rely on visual inspection alone. From this skill's directory, run the bundled analyzer on every target migration file, directory, or stdin:

```bash
python3 scripts/analyze_migration.py <path/to/migration.sql> --format json
python3 scripts/analyze_migration.py <migrations-dir> --format text --fail-on high
```

Target range: PostgreSQL 14 through 18. On Windows, use `python` if `python3` is not on PATH. If the target `.sql` path is not specified, first run `python3 scripts/find_migrations.py --root <project-root>` to locate generated Prisma or Drizzle SQL migrations, then pass each discovered `.sql` file (or their directory) to `scripts/analyze_migration.py`. The analyzer reads `.sql` files only; for Alembic, Rails, or other ORM migrations, first render or export the generated SQL to a temporary `.sql` file, then analyze that file; never claim non-SQL source files were parsed. The analyzer is read-only, uses only the Python standard library, and never connects to a database.

Useful options: `--format json|text|sarif|github|markdown` (default `json`), `--fail-on critical|high|warn|never` (default `critical`, exit code 1 at/above threshold), `--assume-transaction` (treat each file as wrapped in a transaction, so `CONCURRENTLY` becomes PG006), `--ignore PG004,PG005`, `--config <file.json>`, and `--list-rules`. Use `-` as the path to read SQL from stdin.

Inspect the returned JSON. Every finding includes `rule_id`, `severity` (`CRITICAL`, `HIGH`, or `WARN`), `lock_level`, `line`, `statement`, and `remediation`. Exit code `1` means findings at or above the fail-on threshold; exit code `2` means a usage, config, or file error.

| Rule | Severity | Catches |
| --- | --- | --- |
| PG001 | CRITICAL | `CREATE INDEX` without `CONCURRENTLY` (blocks writes) |
| PG002 | CRITICAL | `ADD CONSTRAINT` CHECK/FK/NOT NULL without `NOT VALID`, or UNIQUE/PK/EXCLUDE without `USING INDEX` |
| PG003 | CRITICAL | `ALTER COLUMN ... TYPE` (ACCESS EXCLUSIVE; review rewrite and index rebuild risk) |
| PG004 | HIGH | `DROP INDEX` without `CONCURRENTLY` |
| PG005 | HIGH | `ALTER TABLE` without an active `lock_timeout` |
| PG006 | CRITICAL | `CREATE/DROP INDEX CONCURRENTLY` inside a transaction block |
| PG007 | CRITICAL | Table-rewriting `ADD COLUMN`: volatile DEFAULT, SERIAL type, or stored generated column |
| PG008 | HIGH | `DROP COLUMN` or `RENAME` (breaking for running app versions) |
| PG009 | CRITICAL | `DROP TABLE` (irreversible data loss, ACCESS EXCLUSIVE) |
| PG010 | CRITICAL | `TRUNCATE` (ACCESS EXCLUSIVE, irreversible without backup) |
| PG011 | HIGH | Full-table `UPDATE` or `DELETE` without a real top-level WHERE |
| PG012 | HIGH | `ADD COLUMN ... NOT NULL` without DEFAULT (fails on non-empty tables) |
| PG013 | HIGH | `SET NOT NULL` without a validated `CHECK (col IS NOT NULL)` proof |
| PG014 | HIGH | `REINDEX` without `CONCURRENTLY` |
| PG015 | HIGH | `VACUUM FULL` or `CLUSTER` (full-table ACCESS EXCLUSIVE rewrite) |

Tables created earlier in the same migration are treated as empty, so later statements on them are exempt from table-level lock/rewrite hazards. Inline suppressions require a reason on the comment line:

```sql
-- pg-migration-skill: ignore-next-line PG001 reason: staging table is empty and recreated nightly
CREATE INDEX idx_stage_id ON staging_import (id);
```

Never add a suppression without a concrete, reviewed reason; prefer fixing the migration.

## Step 2: Consult Targeted Reference Rules (Only If Triggered)

Keep context lean. Load reference files only when relevant to the findings:

- If any finding reports an ACCESS EXCLUSIVE, SHARE, SHARE ROW EXCLUSIVE, ROW EXCLUSIVE, or lock-timeout hazard, read `references/lock-matrix.md`.
- If the migration drops or renames objects, changes column data types, adds volatile defaults or serial/stored columns, adds or tightens NOT NULL constraints, or backfills data, read `references/zero-downtime-patterns.md` and switch to an expand-and-contract, multi-deployment plan.

## Step 3: Rewrite Unsafe Statements

For mechanical fixes, use the deterministic rewriter first and inspect its diff. It only edits a file when `--write` is passed:

```bash
python3 scripts/rewrite_migration.py <path/to/migration.sql> --format diff
python3 scripts/rewrite_migration.py <path/to/migration.sql> --write --format text
```

The rewriter inserts `CONCURRENTLY` into blocking index statements, appends `NOT VALID` to CHECK and FOREIGN KEY constraints, and prepends `SET lock_timeout = '2s';` when ALTER TABLE is present. It leaves PG003, PG006, PG007 through PG015 and other non-mechanical changes for manual review.

Apply these mandatory safety transformations before finalizing any migration:

- **Timeouts:** Prepend DDL migrations with fail-fast timeouts so blocked statements cannot pile up behind an ACCESS EXCLUSIVE wait queue:

```sql
SET lock_timeout = '2s';
SET statement_timeout = '5s';
```

  Tune the values for the step; validation and backfill should run separately with their own budgets.

- **Indexes:** Replace blocking `CREATE INDEX` and `DROP INDEX` with `CREATE INDEX CONCURRENTLY` and `DROP INDEX CONCURRENTLY`. Ensure the migration runner executes each concurrent statement outside a `BEGIN ... COMMIT` transaction block. A failed concurrent build can leave an `INVALID` index; check `pg_index.indisvalid`, drop it concurrently, and retry.
- **CHECK and FOREIGN KEY constraints:** Add with `NOT VALID`, then validate in a separate statement: `ALTER TABLE ... VALIDATE CONSTRAINT ...`. Validation takes a lighter lock but still scans the table, so run it outside peak traffic (`CHECK ... NOT VALID` briefly takes ACCESS EXCLUSIVE; `FOREIGN KEY ... NOT VALID` takes SHARE ROW EXCLUSIVE, which still blocks writes).
- **UNIQUE and PRIMARY KEY constraints:** Build the index first with `CREATE UNIQUE INDEX CONCURRENTLY`, then attach it with `ALTER TABLE ... ADD CONSTRAINT ... UNIQUE USING INDEX ...` (or `PRIMARY KEY USING INDEX`). `NOT VALID` is not supported for these constraint types.
- **NOT NULL constraints:** On PostgreSQL 18+, add `NOT NULL` as a table constraint with `NOT VALID`, then validate it separately. On PostgreSQL 14 through 17, add a `CHECK (column IS NOT NULL)` constraint `NOT VALID`, validate it, run `SET NOT NULL` (which can use the valid CHECK to skip the scan), then drop the temporary CHECK.
- **Volatile defaults and serial columns:** Constant and other non-volatile defaults are metadata-only on PostgreSQL 11+, so they do not trigger PG007. Never set a volatile default such as `gen_random_uuid()`, `random()`, `clock_timestamp()`, or `nextval()`, add a SERIAL column, or add a stored generated column on a large existing table in place. Add the column nullable, backfill in small batches, then set the default and `NOT NULL` in later steps.
- **Column type changes:** Review the cast before deploying. Binary-coercible widenings such as `varchar(50)` to `varchar(100)` or `text` may avoid a heap rewrite, but still take ACCESS EXCLUSIVE and may rebuild indexes. For true rewrites such as `integer` to `bigint`, add a new column, dual-write in application code, backfill in batches, switch reads, then drop the old column in a later release.
- **Drops and renames:** Use expand-and-contract. Stop reading and writing the old column or table and ship that release before dropping or renaming it in a later migration. Never combine destructive drops with unrelated schema changes.
- **Full-table writes:** Split `UPDATE` and `DELETE` statements into bounded batches with a deterministic WHERE predicate, committing between batches.

## Step 4: Verify and Output the Report

Re-run the analyzer on every rewritten migration and confirm zero CRITICAL findings remain (or that no finding remains at or above the chosen `--fail-on` threshold). If a local PostgreSQL URL or Docker is available, and the user approves running tests, verify idempotency on an ephemeral local database:

```bash
bash scripts/verify_rollback.sh <path/to/up.sql> <path/to/down.sql>
```

The script creates and drops a temporary local database, refuses non-local hosts, and runs up, down, then up again. Do not point it at production or shared infrastructure.

When the project uses `psql` and the user explicitly approves running migrations locally or on staging, the optional runner adds an advisory lock, SHA-256 checksum drift detection, and per-file transaction policy:

```bash
python3 scripts/migrate.py status --dir <migrations-dir> --database "$DATABASE_URL"
python3 scripts/migrate.py up --dir <migrations-dir> --database "$DATABASE_URL" --dry-run
```

The runner refuses non-local hosts unless `--allow-remote` is passed. Never use it against production from this skill. Do not pass `--allow-remote` without explicit user approval.

Present the final summary using the structure in `assets/migration-report-template.md`. Clearly separate **Blocked (CRITICAL)**, **Requires Multi-Phase Rollout**, and **Safe to Deploy Now**, and include the analyzer's exact rule IDs and line numbers.

## Hard Boundaries

- Never execute DDL, DML, or `EXPLAIN ANALYZE` against a production database URL.
- Never recommend disabling foreign key checks, triggers, or constraint validation globally.
- Never claim a migration is safe after only reading it; the deterministic script must pass with zero CRITICAL findings.
- If the analyzer cannot inspect syntax, for example dynamic SQL inside `DO` blocks, function bodies, or non-PostgreSQL dialects, say so explicitly and do not claim those sections are verified.
- Static analysis narrows risk; it does not replace staged testing against a production-like dataset.
