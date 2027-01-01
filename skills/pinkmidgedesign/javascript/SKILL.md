---
name: javascript
description: "Production modern JavaScript (ES2025 ESM) patterns covering bounded async iteration, composed `AbortSignal` timeouts, immutable `structuredClone` boundaries, and causal error chaining."
license: MIT
metadata:
  category: "Core Web Languages"
  version: "2.4.0"
---

# JavaScript

Production modern JavaScript (ES2025 ESM) patterns covering bounded async iteration, composed `AbortSignal` timeouts, immutable `structuredClone` boundaries, and causal error chaining.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-javascript.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/javascript/scripts/check-javascript.mjs --json || node "$HOME/.agents/skills/javascript/scripts/check-javascript.mjs" --json || node "%USERPROFILE%/.agents/skills/javascript/scripts/check-javascript.mjs" --json || node .claude/skills/javascript/scripts/check-javascript.mjs --json || node .cursor/skills/javascript/scripts/check-javascript.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/javascript/scripts/check-javascript.mjs`, `.claude/skills/javascript/scripts/check-javascript.mjs`, `.cursor/skills/javascript/scripts/check-javascript.mjs` and global `-g` installs at `~/.agents/skills/javascript/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Writing zero-dependency ESM utilities with `AbortSignal.any`, `AbortSignal.timeout`, and bounded concurrency
- Streaming paginated or batched data lazily using native `async function*` generators and `for await...of`
- Preventing shared-reference mutation bugs across caches and worker boundaries with `structuredClone`
- Preserving root failure context across async boundaries via `new Error(msg, { cause })` and clean timer teardown

## Architecture & Implementation Rules

### 1. Cancellation-First Async Control Flow & Bounded Concurrency
- Accept an optional `AbortSignal` on every async helper and compose caller cancellation with per-request deadlines using `AbortSignal.any([callerSignal, AbortSignal.timeout(ms)])`.
- Avoid unbounded `Promise.all(items.map(...))` fan-outs over external I/O; enforce an explicit concurrency ceiling or stream chunks lazily through `async function*` generators.
- Always clear retry timers in `finally` blocks and unregister abort listeners so cancelled operations never pin closures or keep event loops alive.

### 2. Native ESM Hygiene, Immutable Boundaries & Explicit Coercion
- Author pure ES Modules (`"type": "module"`) with explicit file extensions on relative imports and zero hidden side effects at module evaluation time.
- Clone cached or exported mutable snapshots with `structuredClone()` so downstream callers cannot corrupt internal module state by mutating returned objects.
- Reject implicit type coercion: use strict equality (`===`), `Number.isFinite()` checks on numeric inputs, and `URL` / `URLSearchParams` instead of ad-hoc string concatenation.

### 3. Reference Pattern (`src/lib/batchFetcher.mjs`)

```javascript
/**
 * Lazily fetches URLs in bounded concurrent batches with composed cancellation
 * and immutable snapshot isolation.
 *
 * @param {readonly string[]} urls
 * @param {{ batchSize?: number; timeoutMs?: number; signal?: AbortSignal }} [options]
 * @returns {AsyncGenerator<{ url: string; data: unknown }>}
 */
export async function* fetchJsonBatches(urls, options = {}) {
  const batchSize = options.batchSize ?? 4;
  const timeoutMs = options.timeoutMs ?? 5000;
  const callerSignal = options.signal;

  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 32) {
    throw new RangeError(`batchSize must be an integer between 1 and 32, got ${batchSize}`);
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError(`timeoutMs must be positive, got ${timeoutMs}`);
  }

  const cache = new Map();

  async function fetchOne(rawUrl) {
    const normalized = new URL(rawUrl).toString();
    if (cache.has(normalized)) {
      return { url: normalized, data: structuredClone(cache.get(normalized)) };
    }

    const signals = [AbortSignal.timeout(timeoutMs)];
    if (callerSignal) signals.push(callerSignal);
    const combinedSignal = AbortSignal.any(signals);

    let response;
    try {
      response = await fetch(normalized, {
        headers: { accept: "application/json" },
        signal: combinedSignal,
      });
    } catch (cause) {
      throw new Error(`Network failure requesting ${normalized}`, { cause });
    }

    if (!response.ok) {
      throw new Error(`Unexpected HTTP ${response.status} from ${normalized}`);
    }

    const parsed = await response.json();
    cache.set(normalized, structuredClone(parsed));
    return { url: normalized, data: parsed };
  }

  for (let idx = 0; idx < urls.length; idx += batchSize) {
    callerSignal?.throwIfAborted();
    const slice = urls.slice(idx, idx + batchSize);
    const settled = await Promise.all(slice.map((url) => fetchOne(url)));
    for (const item of settled) {
      yield item;
    }
  }
}
```

## JavaScript Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing JavaScript modules, use the bundled read-only workspace inspector to inspect `package.json`, target `*.mjs, *.js` files, and JavaScript architectural gates (`asyncGeneratorAndRangeValidation`, `composedAbortSignalAnyAndStructuredClone`, `errorCauseChainingAndThrowIfAborted`, `noVarOrCommonJsRequireInEsmHygiene`) before modifying files:

```console
node .agents/skills/javascript/scripts/check-javascript.mjs --json
```

*(If loaded from `.cursor/skills/javascript` or `.claude/skills/javascript`, run the corresponding `scripts/check-javascript.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`esmPackageModuleReady`, `targetFilesFound`, `asyncGeneratorAndRangeValidation`, `composedAbortSignalAnyAndStructuredClone`, `errorCauseChainingAndThrowIfAborted`, `noVarOrCommonJsRequireInEsmHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `esmPackageModuleReady`, `targetFilesFound`, `asyncGeneratorAndRangeValidation`, `composedAbortSignalAnyAndStructuredClone`, `errorCauseChainingAndThrowIfAborted`, or `noVarOrCommonJsRequireInEsmHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved JavaScript manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect module format (`type: module`), async concurrency caps, cancellation propagation, and input validation boundaries before refactoring JS code. Run `node .agents/skills/javascript/scripts/check-javascript.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/javascript/scripts/check-javascript.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
