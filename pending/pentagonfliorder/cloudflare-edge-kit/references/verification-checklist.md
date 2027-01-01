# Cloudflare Edge Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Per-tenant quota enforcement delegates to a strongly consistent `DurableObjectNamespace` rather than Workers KV.
- [ ] Cache API keys normalize sorted query strings, strip tracking parameters, and refuse caching responses carrying `Set-Cookie`.
- [ ] All upstream origin fetches set explicit `AbortSignal.timeout(...)` ceilings and inject security response headers.

## 2. Runtime & Reliability Verification

- [ ] Burst test exceeding tenant quota returns HTTP `429` with accurate `Retry-After` and JSON error payload.
- [ ] Second identical `GET` request serves from `caches.default` without issuing a redundant upstream origin subrequest.
- [ ] Simulated slow origin triggers `AbortSignal.timeout` cleanly without hanging the Worker isolate.
