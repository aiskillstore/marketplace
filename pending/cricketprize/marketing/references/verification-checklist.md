# Marketing — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] UTM normalization enforces an explicit medium allowlist and length/character sanitization prior to warehouse ingestion.
- [ ] Server-side and client-side conversion events emit an identical deterministic `eventId` derived from the authoritative order/transaction ID.
- [ ] Consent state (`consent.ads` and `Sec-GPC`) is checked server-side before hashing match keys or dispatching CAPI payloads.

## 2. Runtime & Reliability Verification

- [ ] Unit tests confirm `forwardToAdPlatforms === false` and zero hashed match keys when consent is declined or GPC is active.
- [ ] Duplicate webhook deliveries produce the exact same `eventId` and do not double-count warehouse revenue.
- [ ] Checkout API p99 latency is unaffected when downstream ad-network CAPI endpoints time out or return HTTP 5xx.
