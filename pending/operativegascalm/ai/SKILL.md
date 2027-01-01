---
name: ai
description: "Production AI engineering architecture covering provider-agnostic model routing, sliding-window circuit breakers, per-tenant tokens and spend budgets, deterministic fallback tiers, and latency telemetry."
license: MIT
metadata:
  category: "AI Engineering Core"
  version: "2.4.0"
---

# AI

Production AI engineering architecture covering provider-agnostic model routing, sliding-window circuit breakers, per-tenant tokens and spend budgets, deterministic fallback tiers, and latency telemetry.

## When to Use

Apply this skill when working on tasks involving:

- Building a provider-agnostic AI gateway that decouples application logic from single-vendor LLM outages
- Implementing tiered model routing (fast/cheap classifier tier vs frontier reasoning tier) with strict SLA timeouts
- Enforcing per-tenant tokens/cost rate budgets and circuit breakers to prevent runaway inference bills
- Instrumenting end-to-end AI pipelines with cache hit rates, fallback counters, and structured cost attribution

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-ai.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/ai/scripts/check-ai.mjs --json || node .claude/skills/ai/scripts/check-ai.mjs --json || node .cursor/skills/ai/scripts/check-ai.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/ai/scripts/check-ai.mjs`, `.claude/skills/ai/scripts/check-ai.mjs`, or `.cursor/skills/ai/scripts/check-ai.mjs`.)*

## Architecture & Implementation Rules

### 1. Tiered Provider Routing, Sliding-Window Circuit Breakers & Bounded Failover
- Abstract inference calls behind a narrow typed `ModelProvider` contract carrying explicit `tier`, `maxOutputTokens`, and `AbortSignal` deadline budgets so upstream services never couple to vendor SDK quirks.
- Track consecutive failures and error ratios per provider inside a sliding-window circuit breaker (`closed` -> `open` -> `half-open`) so degraded endpoints fail over immediately instead of piling up queued sockets.
- Restrict automatic retries strictly to idempotent transient errors (`429`, `502`, `503`, `504`, network reset) using bounded jittered backoff; never retry `400` schema errors or policy rejections.

### 2. Per-Tenant Cost Budgets, Prompt Versioning & Deterministic Evaluation Gates
- Enforce hard per-tenant daily/hourly spend ceilings (`maxMicroDollars`) before dispatching requests, rejecting over-budget calls fail-closed with `429` + `Retry-After` rather than letting loops drain credits.
- Version every system prompt template and model configuration tuple in source control alongside golden regression inputs so prompt changes ship through normal PR review and automated eval checks.
- Record per-call provider ID, model tier, prompt version, input/output tokens, estimated cost in micro-dollars, and wall-clock latency as structured telemetry events.

### 3. Reference Pattern (`src/ai/modelGateway.ts`)

```typescript
import { createHash } from 'node:crypto';

export type ModelTier = 'fast' | 'reasoning';
export interface InferenceRequest {
  readonly tenantId: string;
  readonly tier: ModelTier;
  readonly promptVersion: string;
  readonly input: string;
  readonly maxOutputTokens: number;
  readonly timeoutMs?: number;
}
export interface ProviderOutput {
  readonly text: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly costMicroDollars: number;
}
export interface ModelProvider {
  readonly id: string;
  readonly tier: ModelTier;
  invoke(req: InferenceRequest, signal: AbortSignal): Promise<ProviderOutput>;
}
export class BudgetExceededError extends Error {
  constructor(tenantId: string, remainingMicroDollars: number) {
    super(`Tenant '${tenantId}' budget exhausted (remaining=${remainingMicroDollars}uUSD)`);
    this.name = 'BudgetExceededError';
  }
}

export class ResilientAiGateway {
  private readonly breakers = new Map<string, { failures: number; openedUntilMs: number }>();
  private readonly spendByTenant = new Map<string, number>();
  private readonly responseCache = new Map<string, ProviderOutput>();
  constructor(
    private readonly providers: readonly ModelProvider[],
    private readonly config: { readonly failureThreshold: number; readonly cooldownMs: number; readonly tenantBudgetMicroDollars: number },
  ) {}
  private isCircuitOpen(providerId: string, nowMs: number): boolean {
    return (this.breakers.get(providerId)?.openedUntilMs ?? 0) > nowMs;
  }
  async execute(req: InferenceRequest): Promise<ProviderOutput & { providerId: string; cached: boolean }> {
    const spent = this.spendByTenant.get(req.tenantId) ?? 0;
    const remaining = this.config.tenantBudgetMicroDollars - spent;
    if (remaining <= 0) throw new BudgetExceededError(req.tenantId, remaining);
    const key = createHash('sha256').update(`${req.tier}\0${req.promptVersion}\0${req.maxOutputTokens}\0${req.input}`).digest('hex');
    const cached = this.responseCache.get(key);
    if (cached) return { ...cached, providerId: 'cache', cached: true };
    const candidates = this.providers.filter((p) => p.tier === req.tier);
    if (candidates.length === 0) throw new Error(`No model providers configured for tier '${req.tier}'`);
    let lastError: unknown = null;
    for (const provider of candidates) {
      if (this.isCircuitOpen(provider.id, Date.now())) continue;
      try {
        const result = await provider.invoke(req, AbortSignal.timeout(req.timeoutMs ?? 15_000));
        this.breakers.set(provider.id, { failures: 0, openedUntilMs: 0 });
        this.spendByTenant.set(req.tenantId, spent + result.costMicroDollars);
        if (this.responseCache.size < 2048) this.responseCache.set(key, result);
        return { ...result, providerId: provider.id, cached: false };
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 400 || status === 401 || status === 422) throw err;
        lastError = err;
        const failures = (this.breakers.get(provider.id)?.failures ?? 0) + 1;
        this.breakers.set(provider.id, { failures, openedUntilMs: failures >= this.config.failureThreshold ? Date.now() + this.config.cooldownMs : 0 });
      }
    }
    throw new Error(`All providers failed or tripped circuit breaker for tier '${req.tier}': ${String(lastError)}`);
  }
}
```

## AI Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing AI modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and AI architectural gates (`tenantBudgetMicroDollarGuard`, `circuitBreakerStateAndCooldown`, `versionedSha256CacheAndAbortTimeout`, `noUnboundedResponseCacheGrowthHygiene`) before modifying files:

```console
node .agents/skills/ai/scripts/check-ai.mjs --json
```

*(If loaded from `.cursor/skills/ai` or `.claude/skills/ai`, run the corresponding `scripts/check-ai.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`aiGatewayConfigReady`, `targetFilesFound`, `tenantBudgetMicroDollarGuard`, `circuitBreakerStateAndCooldown`, `versionedSha256CacheAndAbortTimeout`, `noUnboundedResponseCacheGrowthHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `aiGatewayConfigReady`, `targetFilesFound`, `tenantBudgetMicroDollarGuard`, `circuitBreakerStateAndCooldown`, `versionedSha256CacheAndAbortTimeout`, or `noUnboundedResponseCacheGrowthHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved AI manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect provider routing tables, circuit-breaker thresholds, tenant budget ledgers, and prompt version manifests before editing. Run `node .agents/skills/ai/scripts/check-ai.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/ai/scripts/check-ai.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
