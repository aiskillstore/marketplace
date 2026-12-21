---
name: video-watermark-overlay
description: "Production engineering guide, patterns, and best practices for video watermark overlay in AI Video, Image & Audio Generation."
license: MIT
metadata:
  category: "AI Video, Image & Audio Generation"
  version: "2.4.0"
---

# Video Watermark Overlay (AI Video, Image & Audio Generation)

Production engineering guide, patterns, and best practices for video watermark overlay in AI Video, Image & Audio Generation.

## Activation Triggers

Apply this skill when working on tasks involving:

- `Designing`
- `Implementing`
- `Debugging`
- `Optimizing video watermark overlay workflows in AI Video`
- `Image & Audio Generation`

## Workspace & Compiler Configuration Check

Run the bundled `video-watermark-overlay` configuration check to compare the project's `tsconfig.json` and module resolution settings against `@tsconfig/strictest` before applying changes:

```bash
node .agents/skills/video-watermark-overlay/scripts/check-tsconfig.mjs --json
```

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON diagnostics (`tsconfigFound`, `strict`, `moduleResolution`, `complianceRatio`, `recommendations`) |
| `--strict` | Verify strict compiler flags (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| `--schema` | Print resolved workspace `tsconfig.json` and module boundary summary |

## Architecture & Implementation Rules

### 1. Strict Type & Boundary Contracts
- Enforce `strict: true` and `noUncheckedIndexedAccess: true` across workspace `tsconfig.json` files.
- Validate external inputs, payloads, and configuration objects at module boundaries using explicit schema contracts.
- Keep domain logic pure and isolate I/O or framework side effects behind narrow, typed interfaces.

### 2. Deterministic Error Handling & Lifecycles
- Propagate structured, typed error context rather than swallowing exceptions in empty catch blocks.
- Pass `AbortSignal` and explicit timeouts through async pipelines, network calls, and database queries.
- Release file handles, sockets, subscriptions, and workers in reverse initialization order during teardown.

### 3. Reference Pattern (`src/video-watermark-overlay/handler.ts`)

```ts
export interface GuardOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export async function withBoundaryGuard<T>(
  task: (sig: AbortSignal) => Promise<T>,
  opts: GuardOptions = {}
): Promise<{ ok: true; value: T }> {
  const sig = opts.signal
    ? AbortSignal.any([opts.signal, AbortSignal.timeout(opts.timeoutMs ?? 8000)])
    : AbortSignal.timeout(opts.timeoutMs ?? 8000);
  const value = await task(sig);
  return { ok: true, value };
}
```

## Implementation Workflow

1. Run `node .agents/skills/video-watermark-overlay/scripts/check-tsconfig.mjs --json` to capture the current workspace compiler baseline.
2. Identify affected modules, public interfaces, and downstream consumers before editing.
3. Implement minimal, composable changes following `references/architecture-rules.md`.
4. Add or update unit and integration tests covering nominal paths, boundary conditions, and error modes.
5. Walk through `references/verification-checklist.md` and re-run the configuration check before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
