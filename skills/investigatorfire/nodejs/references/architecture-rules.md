# Node.js — Detailed Architecture Guide (Node.js 22 LTS / node:http, AsyncLocalStorage, Timeout Tuning & SIGTERM Drain)

## 1. HTTP Server Timeouts, Keep-Alive Alignment & Bounded Stream Ingestion

- Set `server.keepAliveTimeout` slightly higher than the upstream load balancer idle timeout (e.g., 65 s vs 60 s) and `server.headersTimeout` above `keepAliveTimeout` to eliminate intermittent 502 resets.
- Configure `server.requestTimeout` and enforce a hard byte ceiling while reading incoming request streams, destroying the socket with `413 Payload Too Large` immediately on overflow.
- Import all core runtime modules with the explicit `node:` specifier (`node:http`, `node:async_hooks`, `node:crypto`) so bundler and runtime resolution stay unambiguous.
- Never block the V8 event loop with synchronous filesystem calls (`fs.readFileSync`) or synchronous hashing inside request handlers; offload heavy CPU tasks to `node:worker_threads`.
- Use `stream/promises.pipeline()` when piping request/response streams so errors propagate and upstream sources destroy cleanly instead of leaking sockets.
- Monitor `perf_hooks.monitorEventLoopDelay()` p99 latency and fail readiness checks or alert when event-loop stall exceeds 100 ms.
- Use `AbortSignal.timeout(ms)` on every outbound `fetch()` call so hanging third-party endpoints cannot exhaust Node.js undici connection pools.

## 2. AsyncLocalStorage Context, Health Probes & Zero-Drop SIGTERM Drain

- Bind per-request metadata (`requestId`, tenant ID, start timestamp) inside `AsyncLocalStorage.run()` at ingress so logs and downstream HTTP calls carry trace context automatically.
- Separate liveness (`/healthz`, process alive) from readiness (`/readyz`, draining flag + critical dependencies healthy) so orchestrators stop routing traffic before sockets close.
- Make `SIGTERM`/`SIGINT` handlers idempotent: flip readiness to `503`, call `server.closeIdleConnections()`, await `server.close()`, and arm an unref'd force-exit watchdog timer.
- Attach `unhandledRejection` and `uncaughtExceptionMonitor` hooks to emit structured crash telemetry and trigger deterministic shutdown instead of serving corrupted process state.
- Call `.unref()` on graceful-shutdown fallback timers and background sweep intervals so Node.js exits naturally once the final active request finishes.
- Pass explicit `maxHeaderSize` flags (`--max-http-header-size=16384`) and avoid buffering multi-megabyte JSON bodies when streaming NDJSON is feasible.
- Verify in staging that rolling container deployments produce zero `ECONNRESET` or 502 responses under active keep-alive traffic.
