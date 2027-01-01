---
name: nodejs
description: "Production Node.js 22 LTS backend runtime engineering covering HTTP keep-alive and header timeout tuning, AsyncLocalStorage correlation IDs, bounded body streaming, and zero-drop SIGTERM draining."
license: MIT
metadata:
  category: "JavaScript & TypeScript Server Runtimes"
  version: "2.4.0"
---

# Node.js

Production Node.js 22 LTS backend runtime engineering covering HTTP keep-alive and header timeout tuning, AsyncLocalStorage correlation IDs, bounded body streaming, and zero-drop SIGTERM draining.

## When to Use

Apply this skill when working on tasks involving:

- Hardening Node.js 22 HTTP servers with `headersTimeout`, `requestTimeout`, and ALB-aligned `keepAliveTimeout` values
- Propagating request correlation IDs cleanly across async boundaries using `node:async_hooks` `AsyncLocalStorage`
- Reading untrusted request streams with strict byte limits and `AbortSignal` cancellation to stop OOM attacks
- Implementing idempotent `SIGTERM`/`SIGINT` graceful shutdown using `/readyz` flips and `server.closeIdleConnections()`
- Eliminating event-loop starvation, unhandled promise rejections, and backpressure drops in `node:stream` pipelines
- Migrating Node.js services to native ESM `node:` built-in imports (`node:http`, `node:crypto`, `node:stream/promises`)

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-nodejs.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/nodejs/scripts/check-nodejs.mjs --json || node .claude/skills/nodejs/scripts/check-nodejs.mjs --json || node .cursor/skills/nodejs/scripts/check-nodejs.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/nodejs/scripts/check-nodejs.mjs`, `.claude/skills/nodejs/scripts/check-nodejs.mjs`, or `.cursor/skills/nodejs/scripts/check-nodejs.mjs`.)*

## Architecture & Implementation Rules

### 1. HTTP Server Timeouts, Keep-Alive Alignment & Bounded Stream Ingestion
- Set `server.keepAliveTimeout` slightly higher than the upstream load balancer idle timeout (e.g., 65 s vs 60 s) and `server.headersTimeout` above `keepAliveTimeout` to eliminate intermittent 502 resets.
- Configure `server.requestTimeout` and enforce a hard byte ceiling while reading incoming request streams, destroying the socket with `413 Payload Too Large` immediately on overflow.
- Import all core runtime modules with the explicit `node:` specifier (`node:http`, `node:async_hooks`, `node:crypto`) so bundler and runtime resolution stay unambiguous.
- Never block the V8 event loop with synchronous filesystem calls (`fs.readFileSync`) or synchronous hashing inside request handlers; offload heavy CPU tasks to `node:worker_threads`.

### 2. AsyncLocalStorage Context, Health Probes & Zero-Drop SIGTERM Drain
- Bind per-request metadata (`requestId`, tenant ID, start timestamp) inside `AsyncLocalStorage.run()` at ingress so logs and downstream HTTP calls carry trace context automatically.
- Separate liveness (`/healthz`, process alive) from readiness (`/readyz`, draining flag + critical dependencies healthy) so orchestrators stop routing traffic before sockets close.
- Make `SIGTERM`/`SIGINT` handlers idempotent: flip readiness to `503`, call `server.closeIdleConnections()`, await `server.close()`, and arm an unref'd force-exit watchdog timer.
- Attach `unhandledRejection` and `uncaughtExceptionMonitor` hooks to emit structured crash telemetry and trigger deterministic shutdown instead of serving corrupted process state.

### 3. Reference Pattern (`src/server/gracefulHttpServer.ts`)

```typescript
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';

interface RequestContext { readonly requestId: string; readonly startedAtMs: number; }
const requestStore = new AsyncLocalStorage<RequestContext>();
const MAX_BODY_BYTES = 1_048_576;

async function readBoundedBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.byteLength;
    if (total > maxBytes) throw Object.assign(new Error('Payload too large'), { statusCode: 413 });
    chunks.push(buf);
  }
  return Buffer.concat(chunks, total);
}

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(payload) });
  res.end(payload);
}

export function createProductionServer(port: number) {
  let draining = false;
  const server = http.createServer((req, res) => {
    const headerId = req.headers['x-request-id'];
    const requestId = typeof headerId === 'string' && headerId.length <= 64 ? headerId : randomUUID();
    res.setHeader('x-request-id', requestId);
    requestStore.run({ requestId, startedAtMs: Date.now() }, async () => {
      try {
        if (req.url === '/healthz') return sendJson(res, 200, { status: 'ok', requestId });
        if (req.url === '/readyz') return sendJson(res, draining ? 503 : 200, { ready: !draining, requestId });
        if (req.method === 'POST' && req.url === '/ingest') {
          const raw = await readBoundedBody(req, MAX_BODY_BYTES);
          return sendJson(res, 202, { acceptedBytes: raw.byteLength, requestId });
        }
        sendJson(res, 404, { error: 'not_found', requestId });
      } catch (err) {
        const status = typeof (err as { statusCode?: number }).statusCode === 'number' ? (err as { statusCode: number }).statusCode : 500;
        if (!res.headersSent) sendJson(res, status, { error: status === 413 ? 'payload_too_large' : 'internal_error', requestId });
      }
    });
  });

  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 30_000;

  let shutdownStarted = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shutdownStarted) return;
    shutdownStarted = true;
    draining = true;
    server.closeIdleConnections();
    const forceTimer = setTimeout(() => process.exit(1), 15_000).unref();
    server.close(() => { clearTimeout(forceTimer); process.exitCode = signal === 'SIGTERM' ? 0 : 130; });
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  server.listen(port);
  return server;
}
```

## Node.js Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Node.js modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, target `*.ts, *.js, *.mjs` files, and Node.js architectural gates (`asyncLocalStorageAndBoundedBodyStream`, `keepAliveHeadersAndRequestTimeouts`, `idempotentSigtermDrainAndCloseIdle`, `noImmediateProcessExitOnSigtermHygiene`) before modifying files:

```console
node .agents/skills/nodejs/scripts/check-nodejs.mjs --json
```

*(If loaded from `.cursor/skills/nodejs` or `.claude/skills/nodejs`, run the corresponding `scripts/check-nodejs.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`nodejs22PackageConfigReady`, `targetFilesFound`, `asyncLocalStorageAndBoundedBodyStream`, `keepAliveHeadersAndRequestTimeouts`, `idempotentSigtermDrainAndCloseIdle`, `noImmediateProcessExitOnSigtermHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `nodejs22PackageConfigReady`, `targetFilesFound`, `asyncLocalStorageAndBoundedBodyStream`, `keepAliveHeadersAndRequestTimeouts`, `idempotentSigtermDrainAndCloseIdle`, or `noImmediateProcessExitOnSigtermHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Node.js manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `package.json` `engines.node` target, HTTP server timeout settings, and container `SIGTERM` grace period before modifying Node.js server ingress. Run `node .agents/skills/nodejs/scripts/check-nodejs.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/nodejs/scripts/check-nodejs.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
