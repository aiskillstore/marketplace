# Vercel — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every serverless route sets an explicit `maxDuration` ceiling and avoids unbounded synchronous external calls on the hot response path.
- [ ] Public cacheable endpoints declare explicit `Vercel-CDN-Cache-Control` policies while authenticated and webhook endpoints enforce `no-store`.
- [ ] All deployment secrets are partitioned cleanly between Preview and Production scopes with zero hardcoded credentials in `vercel.json`.

## 2. Runtime & Reliability Verification

- [ ] Signed webhook requests return `202` with matching `x-vercel-id` correlation while invalid HMAC digests fail closed with `401`.
- [ ] `waitUntil()` background tasks complete reliably under timeout caps without delaying client HTTP responses.
- [ ] Production custom domains serve strict security headers and verified cache hit ratios (`x-vercel-cache`) on static and ISR routes.
