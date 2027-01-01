# Cloudflare Edge Kit — Detailed Architecture Guide (TypeScript / Cloudflare Workers, Durable Object Limiters, Cache API & WaitUntil)

## 1. Edge Isolation, Strong Rate Limiting & Web Crypto Verification

- Use Durable Objects (`DurableObjectNamespace`) for atomic rate limits, quotas, and distributed locks; never use Workers KV as a rate-limit counter because KV writes propagate eventually across PoPs.
- Authenticate signed edge requests using native `crypto.subtle` (`HMAC` SHA-256) and constant-time comparison rather than bundling heavy Node polyfills into the Worker isolate.
- Keep zero mutable per-request state in module-level globals across `fetch()` invocations because V8 isolates are reused concurrently across distinct tenants.
- Bind secrets (`SIGNING_SECRET`, upstream tokens) exclusively via Wrangler encrypted secrets rather than plain `[vars]` in `wrangler.toml`.
- Return explicit `Retry-After` and `X-RateLimit-Remaining` headers with HTTP `429` responses so SDK clients apply jittered backoff cleanly.

## 2. Deterministic Cache Keys, WaitUntil Hygiene & Fail-Closed Proxying

- Normalize Cache API keys (`caches.default`) by stripping volatile tracking query parameters and cloning responses before invoking `ctx.waitUntil(cache.put(...))`.
- Always pass an explicit `AbortSignal.timeout(...)` on upstream `fetch()` calls from Workers so hung origins cannot exhaust edge worker CPU or subrequest limits.
- Attach baseline security headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) on every edge response before returning to the eyeball.
- Never store `Set-Cookie` or authenticated private payloads inside shared `caches.default` entries without strict `Cache-Control: private, no-store` guards.
- Pin `compatibility_date` in `wrangler.toml` and test Durable Object alarms and Cache API flows locally with `wrangler dev` / Vitest Workers pool.
