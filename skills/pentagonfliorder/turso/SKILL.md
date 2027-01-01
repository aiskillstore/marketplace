---
name: turso
description: "Production Turso and libSQL engineering covering local embedded replicas with microsecond reads, explicit `client.sync()` watermarks, parameterized queries, and atomic multi-statement write batches."
license: MIT
metadata:
  category: "Edge And Serverless Databases"
  version: "2.4.0"
---

# Turso

Production Turso and libSQL engineering covering local embedded replicas with microsecond reads, explicit `client.sync()` watermarks, parameterized queries, and atomic multi-statement write batches.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-turso.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/turso/scripts/check-turso.mjs --json || node "$HOME/.agents/skills/turso/scripts/check-turso.mjs" --json || node "%USERPROFILE%/.agents/skills/turso/scripts/check-turso.mjs" --json || node .claude/skills/turso/scripts/check-turso.mjs --json || node .cursor/skills/turso/scripts/check-turso.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/turso/scripts/check-turso.mjs`, `.claude/skills/turso/scripts/check-turso.mjs`, `.cursor/skills/turso/scripts/check-turso.mjs` and global `-g` installs at `~/.agents/skills/turso/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Configuring `@libsql/client` embedded replicas (`url` local file + `syncUrl` Turso primary + `syncInterval`)
- Guaranteeing read-your-writes consistency across embedded replicas using explicit `client.sync()` barriers
- Executing multi-statement atomic writes via `client.batch(..., 'write')` and interactive `client.transaction('write')`
- Enforcing database-per-tenant isolation and scoped Turso group tokens in multi-tenant SaaS backends
- Eliminating SQL injection and N+1 network round-trips over HTTP/Hrana with parameterized batch queries
- Hardening embedded SQLite replica encryption (`encryptionKey`), startup sync health, and graceful shutdown

## Architecture & Implementation Rules

### 1. Embedded Replica Topology, Sync Hygiene & Encryption
- For low-latency container/VM workloads, bind `url` to a local disk file (`file:data/turso-replica.db`) paired with `syncUrl: 'libsql://...'`, `authToken`, and a bounded `syncInterval` (e.g., 60s), calling `await client.sync()` once during boot before serving traffic.
- In ephemeral stateless edge isolates without persistent local disks, connect directly to `libsql://` (or `https://`) via Hrana and minimize RTTs by grouping queries into `client.batch(...)`.
- Guarantee read-your-writes on critical flows by syncing the embedded replica immediately after cross-node writes (or comparing returned `frame_no` watermarks from `sync()`).
- Enable local-at-rest encryption (`encryptionKey` sourced from secrets manager) whenever embedded replica files reside on shared or ephemeral host volumes.

### 2. Atomic Write Batches, Parameterization & Transaction Cleanup
- Pass all dynamic inputs exclusively via positional or named `args` placeholders (`?` or `:name`); never interpolate user values into `sql` strings.
- Prefer `client.batch(statements, 'write')` for multi-statement mutations that do not depend on intermediate application logic, completing an entire atomic transaction in one network round-trip to the primary.
- When interactive read-modify-write logic is required, wrap `const tx = await client.transaction('write')` in `try / catch / finally`, explicitly rolling back on errors and closing `tx` in `finally` to avoid leaked primary write locks.
- Keep `PRAGMA foreign_keys = ON;` enforced and structure schema migrations via idempotent, forward-only SQL scripts applied against the Turso primary before rolling out new replica consumers.

### 3. Reference Pattern (`src/db/tursoReplicaClient.ts`)

```typescript
import { createClient, type Client, type InStatement, type ResultSet } from '@libsql/client';

export interface TursoReplicaConfig {
  readonly localPath: string;
  readonly syncUrl: string;
  readonly authToken: string;
  readonly encryptionKey?: string;
  readonly syncIntervalSec?: number;
}

export class TursoTenantStore {
  private readonly client: Client;
  private lastSyncedFrame = 0;

  constructor(cfg: TursoReplicaConfig) {
    if (!cfg.syncUrl.startsWith('libsql://') && !cfg.syncUrl.startsWith('https://')) {
      throw new Error('Turso syncUrl must use libsql:// or https://');
    }
    if (!cfg.authToken) throw new Error('Turso authToken is required');
    this.client = createClient({
      url: `file:${cfg.localPath}`,
      syncUrl: cfg.syncUrl,
      authToken: cfg.authToken,
      encryptionKey: cfg.encryptionKey,
      syncInterval: cfg.syncIntervalSec ?? 60,
    });
  }

  async bootstrap(): Promise<number> {
    const rep = await this.client.sync();
    this.lastSyncedFrame = rep?.frame_no ?? this.lastSyncedFrame;
    return this.lastSyncedFrame;
  }

  async ensureReadFreshness(minFrameNo: number): Promise<void> {
    if (minFrameNo > this.lastSyncedFrame) {
      const rep = await this.client.sync();
      this.lastSyncedFrame = Math.max(this.lastSyncedFrame, rep?.frame_no ?? minFrameNo);
    }
  }

  async recordUsageAtomic(tenantId: string, eventId: string, units: number): Promise<number> {
    if (!Number.isInteger(units) || units <= 0) {
      throw new Error('Usage units must be a positive integer');
    }
    const statements: InStatement[] = [
      {
        sql: 'INSERT INTO usage_events (id, tenant_id, units, created_ms) VALUES (:id, :tenantId, :units, :ts)',
        args: { id: eventId, tenantId, units, ts: Date.now() },
      },
      {
        sql: 'UPDATE tenant_quotas SET used_units = used_units + :units WHERE tenant_id = :tenantId AND (used_units + :units) <= max_units',
        args: { tenantId, units },
      },
    ];
    const results: ResultSet[] = await this.client.batch(statements, 'write');
    if (results[1].rowsAffected !== 1) {
      throw new Error('Tenant quota exceeded or tenant missing');
    }
    const rep = await this.client.sync();
    this.lastSyncedFrame = Math.max(this.lastSyncedFrame, rep?.frame_no ?? this.lastSyncedFrame);
    return this.lastSyncedFrame;
  }

  async close(): Promise<void> {
    this.client.close();
  }
}
```

## Turso Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Turso modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Turso architectural gates (`embeddedReplicaWithTlsSyncUrlAndEncryption`, `frameNoReadYourWritesSync`, `parameterizedAtomicWriteBatchAndClose`, `noInsecureHttpSyncUrlInTursoHygiene`) before modifying files:

```console
node .agents/skills/turso/scripts/check-turso.mjs --json
```

*(If loaded from `.cursor/skills/turso` or `.claude/skills/turso`, run the corresponding `scripts/check-turso.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`libsqlClientPackageReady`, `targetFilesFound`, `embeddedReplicaWithTlsSyncUrlAndEncryption`, `frameNoReadYourWritesSync`, `parameterizedAtomicWriteBatchAndClose`, `noInsecureHttpSyncUrlInTursoHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `libsqlClientPackageReady`, `targetFilesFound`, `embeddedReplicaWithTlsSyncUrlAndEncryption`, `frameNoReadYourWritesSync`, `parameterizedAtomicWriteBatchAndClose`, or `noInsecureHttpSyncUrlInTursoHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Turso manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Turso group/database topology, `@libsql/client` embedded-replica paths, and migration scripts before changing read/write paths. Run `node .agents/skills/turso/scripts/check-turso.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/turso/scripts/check-turso.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
