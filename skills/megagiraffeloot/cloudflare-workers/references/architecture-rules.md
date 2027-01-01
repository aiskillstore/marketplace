# Cloudflare Workers — Detailed Architecture Guide (TypeScript / Cloudflare Workers Runtime (`ExportedHandler`, Web Crypto, Cache API & KV))

## 1. Isolate-Safe Statelessness, Typed `Env` Bindings & Custom Routes

- Treat Cloudflare Workers isolates as shared across requests: never store per-request secrets, auth claims, or tenant state in module-level globals — pass typed `Env` bindings explicitly through `ExportedHandler<Env>`.
- Pin `compatibility_date` explicitly in `wrangler.toml`, set `workers_dev = false` for production environments, and bind services strictly to versioned Custom Domains or Route patterns.
- Use standard Web Crypto (`crypto.subtle.importKey` + `crypto.subtle.verify`) for constant-time HMAC/JWT validation and avoid buffering large request/response bodies in memory when `ReadableStream` pass-through suffices.
- Use Durable Objects when strict single-writer serialization or strongly consistent rate limiting is required; reserve Workers KV strictly for eventually consistent, read-heavy edge metadata.
- Manage production secrets exclusively via `wrangler secret put` (never committed under `[vars]` in `wrangler.toml`).

## 2. Normalized Cache API, Bounded Subrequests & `ctx.waitUntil` Discipline

- Construct explicit normalized cache keys (`new Request(canonicalUrl, { method: 'GET' })`) stripped of volatile query parameters and sensitive auth headers before reading or writing `caches.default`.
- Attach `AbortSignal.timeout(...)` to every upstream `fetch()` subrequest and guard against Worker subrequest ceilings and recursive proxy loops (`cf-worker` / custom hop headers).
- Offload non-critical structured telemetry and cache-write operations to `ctx.waitUntil(...)` with isolated `.catch()` error handling so client responses return immediately without risking unhandled rejections.
- Test Workers locally using `wrangler dev` and `@cloudflare/vitest-pool-workers` against Miniflare runtime bindings so Cache API, KV, and Durable Object behaviors match edge semantics.
- Set strict `Cache-Control` and `Vary` headers explicitly on synthesized edge responses so CDN layers never cache private tenant payloads.
