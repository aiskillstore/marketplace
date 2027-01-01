# Node.js — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `package.json` targets Node.js 22 LTS and all core runtime modules use explicit `node:` specifier imports.
- [ ] `keepAliveTimeout` exceeds upstream proxy idle timeout, `headersTimeout > keepAliveTimeout`, and `requestTimeout` is explicitly bounded.
- [ ] Every request body reader enforces a hard `MAX_BODY_BYTES` ceiling and rejects oversize payloads with HTTP `413`.
- [ ] `AsyncLocalStorage` binds per-request correlation IDs at ingress and echoes `x-request-id` on responses.
- [ ] `SIGTERM` handler is idempotent, flips `/readyz` to `503`, calls `server.closeIdleConnections()`, and uses an `.unref()` watchdog.

## 2. Runtime & Reliability Verification

- [ ] Sending `SIGTERM` during an active in-flight request completes the request cleanly before exiting with code `0`.
- [ ] Streaming a payload exceeding `MAX_BODY_BYTES` aborts promptly with HTTP `413` without spiking V8 heap usage.
- [ ] Concurrent requests maintain isolated `requestId` values inside `AsyncLocalStorage` across asynchronous awaits.
