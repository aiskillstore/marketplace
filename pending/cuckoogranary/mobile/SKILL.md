---
name: mobile
description: "Cross-platform mobile systems architecture covering offline-first transactional outboxes, deterministic idempotency keys, radio-aware retry backoff, and cold-start budget enforcement."
license: MIT
metadata:
  category: "Mobile Systems Architecture"
  version: "2.4.0"
---

# Mobile

Cross-platform mobile systems architecture covering offline-first transactional outboxes, deterministic idempotency keys, radio-aware retry backoff, and cold-start budget enforcement.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-mobile.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/mobile/scripts/check-mobile.mjs --json || node "$HOME/.agents/skills/mobile/scripts/check-mobile.mjs" --json || node "%USERPROFILE%/.agents/skills/mobile/scripts/check-mobile.mjs" --json || node .claude/skills/mobile/scripts/check-mobile.mjs --json || node .cursor/skills/mobile/scripts/check-mobile.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/mobile/scripts/check-mobile.mjs`, `.claude/skills/mobile/scripts/check-mobile.mjs`, `.cursor/skills/mobile/scripts/check-mobile.mjs` and global `-g` installs at `~/.agents/skills/mobile/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Designing offline-first mobile mutation queues that survive airplane mode, subway drops, and app kills
- Preventing duplicate server writes during shaky cellular retries with deterministic idempotency keys
- Tuning mobile sync schedulers for battery life, radio wake coalescing, and foreground/background transitions
- Establishing cross-platform mobile architecture contracts for auth session refresh, deep links, and cold-start latency

## Architecture & Implementation Rules

### 1. Transactional Outbox & Idempotent Cellular Retries
- Persist every user mutation to local durable storage with a client-generated `idempotencyKey` and monotonic sequence before attempting any network request so app termination never loses edits.
- Classify HTTP failures strictly into transient (network timeout, `408`, `429`, `5xx`) versus permanent (`400`, `403`, `409`, `422`) so permanent schema errors move immediately to a dead-letter queue instead of draining battery in infinite loops.
- Use capped exponential backoff with jitter (`baseDelayMs * 2^attempt`) and reset backoff counters only when reachability transitions from offline to online.

### 2. Cold-Start Budget, Secure Storage & Deep-Link Hardening
- Keep critical-path app startup under 500ms by deferring non-essential SDKs (analytics, crash breadcrumbs, feature flags) until after the first interactive frame renders.
- Store access and refresh tokens exclusively in OS hardware-backed secure enclaves (iOS Keychain / Android Keystore) and serialize concurrent `401` session refreshes through a single shared mutex promise.
- Validate every Universal Link / App Link payload against an explicit route allowlist and parameter schema before navigating, guarding against open-redirect and auth-bypass deep links.

### 3. Reference Pattern (`src/mobile-core/OfflineSyncQueue.ts`)

```typescript
export interface OutboxMutation {
  readonly idempotencyKey: string;
  readonly endpoint: string;
  readonly payloadJson: string;
  attempts: number;
  nextAttemptAtMs: number;
}

export interface OutboxStorage {
  loadPending(): Promise<OutboxMutation[]>;
  savePending(items: readonly OutboxMutation[]): Promise<void>;
  moveToDeadLetter(item: OutboxMutation, reason: string): Promise<void>;
}

export type DispatchOutcome = { ok: true } | { ok: false; retryable: boolean; reason: string };

export class OfflineSyncQueue {
  private flushing = false;
  private online = true;
  private readonly maxAttempts = 6;
  private readonly maxBackoffMs = 60_000;

  constructor(
    private readonly storage: OutboxStorage,
    private readonly dispatch: (item: OutboxMutation) => Promise<DispatchOutcome>,
    private readonly nowMs: () => number = () => Date.now(),
  ) {}

  setOnline(isOnline: boolean): void {
    const recovered = !this.online && isOnline;
    this.online = isOnline;
    if (recovered) void this.flush();
  }

  async enqueue(endpoint: string, payload: unknown, idempotencyKey: string): Promise<void> {
    const queue = await this.storage.loadPending();
    if (queue.some((m) => m.idempotencyKey === idempotencyKey)) return;
    queue.push({ idempotencyKey, endpoint, payloadJson: JSON.stringify(payload), attempts: 0, nextAttemptAtMs: 0 });
    await this.storage.savePending(queue);
    if (this.online) await this.flush();
  }

  async flush(): Promise<number> {
    if (this.flushing || !this.online) return 0;
    this.flushing = true;
    let synced = 0;
    try {
      const remaining: OutboxMutation[] = [];
      for (const item of await this.storage.loadPending()) {
        if (item.nextAttemptAtMs > this.nowMs()) { remaining.push(item); continue; }
        const res = await this.dispatch(item);
        if (res.ok) { synced += 1; continue; }
        item.attempts += 1;
        if (!res.retryable || item.attempts >= this.maxAttempts) {
          await this.storage.moveToDeadLetter(item, res.reason);
          continue;
        }
        const delay = Math.min(this.maxBackoffMs, 1_000 * 2 ** (item.attempts - 1));
        item.nextAttemptAtMs = this.nowMs() + delay;
        remaining.push(item);
      }
      await this.storage.savePending(remaining);
      return synced;
    } finally {
      this.flushing = false;
    }
  }
}
```

## Mobile Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Mobile modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.tsx` files, and Mobile architectural gates (`idempotencyDeduplicatedOutboxEnqueue`, `reentrancyLockAndOnlineTransitionWake`, `deadLetterRoutingAndExponentialBackoff`, `noInfiniteUnboundedMobileRetryLoopHygiene`) before modifying files:

```console
node .agents/skills/mobile/scripts/check-mobile.mjs --json
```

*(If loaded from `.cursor/skills/mobile` or `.claude/skills/mobile`, run the corresponding `scripts/check-mobile.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`mobileOutboxTsConfigReady`, `targetFilesFound`, `idempotencyDeduplicatedOutboxEnqueue`, `reentrancyLockAndOnlineTransitionWake`, `deadLetterRoutingAndExponentialBackoff`, `noInfiniteUnboundedMobileRetryLoopHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `mobileOutboxTsConfigReady`, `targetFilesFound`, `idempotencyDeduplicatedOutboxEnqueue`, `reentrancyLockAndOnlineTransitionWake`, `deadLetterRoutingAndExponentialBackoff`, or `noInfiniteUnboundedMobileRetryLoopHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Mobile manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Map offline mutation paths, durable local store durability, and cellular retry boundaries before writing mobile sync logic. Run `node .agents/skills/mobile/scripts/check-mobile.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/mobile/scripts/check-mobile.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
