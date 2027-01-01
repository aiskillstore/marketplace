# Vercel — Detailed Architecture Guide (Vercel Platform / `@vercel/functions`, Fluid Compute, CDN Cache Headers & HMAC Webhooks)

## 1. Bounded Serverless Execution & Non-Blocking Background Work

- Declare explicit `maxDuration` exports and pin compute regions close to primary databases so cold starts and cross-region query latency stay tightly bounded.
- Offload post-response audit logging, cache warming, and webhook fan-out to `waitUntil()` from `@vercel/functions` so clients receive fast status acknowledgments without premature runtime termination.
- Verify webhook signatures against raw request bytes using Web Crypto `crypto.subtle` before parsing untrusted JSON payloads or mutating downstream state.
- Correlate every structured log entry with the incoming `x-vercel-id` header so production traces link cleanly across edge routing and function execution logs.
- Store secrets strictly in environment-scoped Vercel project variables (Preview vs Production) and prefer OIDC federation over static long-lived provider keys.

## 2. Explicit Edge Cache Partitioning & Preview Deployment Hygiene

- Use `Vercel-CDN-Cache-Control` alongside `Cache-Control` when edge CDN retention should differ from end-user browser caching, and attach `Vary` headers whenever output depends on locale or encoding.
- Force `no-store` on authenticated API responses and webhook endpoints so private tenant data is never cached at shared edge POPs.
- Configure `vercel.json` with strict security headers (`Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`) and disable search engine indexing on non-production preview hosts.
- Validate `vercel build` and environment variable schemas in CI before promotion so broken rewrites or missing runtime variables fail prior to production alias cutover.
- Bind production traffic strictly to verified custom apex/subdomain hostnames rather than exposing ephemeral preview URLs to external integrations.
