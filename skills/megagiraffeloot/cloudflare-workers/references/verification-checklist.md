# Cloudflare Workers — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `wrangler.toml` pins `compatibility_date`, sets `workers_dev = false` on production environments, and keeps secrets out of `[vars]`.
- [ ] All request state stays scoped inside the Worker entry handler with zero cross-request mutable module globals.
- [ ] Cache API keys are explicitly normalized to strip private headers and volatile query strings before `caches.default.put`.

## 2. Runtime & Reliability Verification

- [ ] Miniflare / `@cloudflare/vitest-pool-workers` tests confirm invalid HMAC signatures return `401` and upstream stalls abort cleanly with `504`.
- [ ] `ctx.waitUntil` background writes swallow non-fatal rejections cleanly without dropping the client response.
- [ ] Rate-limit boundaries return `429` with an explicit `Retry-After` header under burst traffic.
