---
name: planetscale
description: "Production PlanetScale and Vitess engineering covering sharded `vschema.json` primary vindex colocation, consistent unique lookup vindexes, sequence tables, database branches, and non-blocking deploy requests."
license: MIT
metadata:
  category: "Edge And Serverless Databases"
  version: "2.4.0"
---

# PlanetScale

Production PlanetScale and Vitess engineering covering sharded `vschema.json` primary vindex colocation, consistent unique lookup vindexes, sequence tables, database branches, and non-blocking deploy requests.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-planetscale.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/planetscale/scripts/check-planetscale.mjs --json || node "$HOME/.agents/skills/planetscale/scripts/check-planetscale.mjs" --json || node "%USERPROFILE%/.agents/skills/planetscale/scripts/check-planetscale.mjs" --json || node .claude/skills/planetscale/scripts/check-planetscale.mjs --json || node .cursor/skills/planetscale/scripts/check-planetscale.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/planetscale/scripts/check-planetscale.mjs`, `.claude/skills/planetscale/scripts/check-planetscale.mjs`, `.cursor/skills/planetscale/scripts/check-planetscale.mjs` and global `-g` installs at `~/.agents/skills/planetscale/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Authoring Vitess/PlanetScale `vschema.json` definitions with co-located `tenant_id` primary `xxhash` vindexes
- Mapping secondary unique lookups across shards using `consistent_lookup_unique` vindexes and unsharded lookup tables
- Replacing MySQL `AUTO_INCREMENT` across sharded tables with Vitess unsharded sequence tables
- Executing zero-downtime schema changes through PlanetScale branches and Online DDL Deploy Requests
- Eliminating cross-shard scatter-gather queries and distributed 2PC overhead in VTGate query routing
- Configuring PlanetScale read-only replicas, connection-string pooling, and MySQL InnoDB primary-key hygiene

## Architecture & Implementation Rules

### 1. Shard-Key Colocation, Vindex Design & Sequence Tables
- Choose a single high-cardinality, immutable primary sharding key (`tenant_id`) shared across all core transactional tables (`tenants`, `users`, `orders`, `order_items`) using `xxhash` so joins and transactions execute single-shard with zero scatter-gather.
- Declare `consistent_lookup_unique` secondary vindexes backed by unsharded lookup tables (with `owner` pointing to the authoritative sharded table) so lookups by `email_sha256` or `order_id` resolve in O(1) directly to one shard.
- Replace per-shard MySQL `AUTO_INCREMENT` on sharded tables with a Vitess `auto_increment` sequence backed by an unsharded sequence table (or ULID/UUIDv7 application IDs) so IDs never collide across shards.
- Avoid cross-shard foreign keys and distributed two-phase commit (`TWOPC`) transactions on hot paths; enforce referential integrity within the co-located tenant shard and via application invariants.

### 2. Branch-Based Deploy Requests, Online DDL & Safe Reverts
- Never run destructive `ALTER TABLE` directly on `main`; develop DDL on isolated PlanetScale development branches, open a Deploy Request, and verify the linter diff before applying.
- Follow expand-contract for column renames and type changes: add the new column in Deploy Request #1, dual-write and backfill in application code, then drop the deprecated column in Deploy Request #2 so Instant Revert stays viable.
- Keep long-running reporting and analytics queries routed to dedicated read-only replica connection strings (`@replica`) so analytical scans cannot saturate primary InnoDB buffer pools.
- Use PlanetScale's `boost` or query-plan insights alongside covering secondary InnoDB indexes to eliminate high `rows_examined / rows_returned` ratios before scaling cluster compute.

### 3. Reference Pattern (`db/planetscale/vschema.json`)

```json
{
  "sharded": true,
  "vindexes": {
    "tenant_xxhash": {
      "type": "xxhash"
    },
    "user_email_lookup": {
      "type": "consistent_lookup_unique",
      "params": {
        "table": "unsharded.user_email_hash_lookup",
        "from": "email_sha256",
        "to": "tenant_id"
      },
      "owner": "users"
    },
    "order_id_lookup": {
      "type": "consistent_lookup_unique",
      "params": {
        "table": "unsharded.order_id_tenant_lookup",
        "from": "id",
        "to": "tenant_id"
      },
      "owner": "orders"
    }
  },
  "tables": {
    "tenants": {
      "column_vindexes": [
        { "column": "id", "name": "tenant_xxhash" }
      ]
    },
    "users": {
      "column_vindexes": [
        { "column": "tenant_id", "name": "tenant_xxhash" },
        { "column": "email_sha256", "name": "user_email_lookup" }
      ]
    },
    "orders": {
      "column_vindexes": [
        { "column": "tenant_id", "name": "tenant_xxhash" },
        { "column": "id", "name": "order_id_lookup" }
      ],
      "auto_increment": {
        "column": "id",
        "sequence": "unsharded.orders_seq"
      }
    },
    "order_items": {
      "column_vindexes": [
        { "column": "tenant_id", "name": "tenant_xxhash" }
      ]
    }
  }
}
```

## PlanetScale Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing PlanetScale modules, use the bundled read-only workspace inspector to inspect `db/planetscale/vschema.json`, `vschema.json`, `package.json`, target `*.json` files, and PlanetScale architectural gates (`shardedTenantXxhashPrimaryVindex`, `consistentLookupUniqueWithOwner`, `vitessSequenceTableAutoIncrement`, `noUnownedLookupVindexInPlanetScaleHygiene`) before modifying files:

```console
node .agents/skills/planetscale/scripts/check-planetscale.mjs --json
```

*(If loaded from `.cursor/skills/planetscale` or `.claude/skills/planetscale`, run the corresponding `scripts/check-planetscale.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`vitessVschemaJsonReady`, `targetFilesFound`, `shardedTenantXxhashPrimaryVindex`, `consistentLookupUniqueWithOwner`, `vitessSequenceTableAutoIncrement`, `noUnownedLookupVindexInPlanetScaleHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `vitessVschemaJsonReady`, `targetFilesFound`, `shardedTenantXxhashPrimaryVindex`, `consistentLookupUniqueWithOwner`, `vitessSequenceTableAutoIncrement`, or `noUnownedLookupVindexInPlanetScaleHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved PlanetScale manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect the keyspace `vschema.json`, PlanetScale branch status, and Query Insights slow/scatter plans before proposing schema or sharding changes. Run `node .agents/skills/planetscale/scripts/check-planetscale.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/planetscale/scripts/check-planetscale.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
