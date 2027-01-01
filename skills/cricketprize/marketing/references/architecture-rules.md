# Marketing — Detailed Architecture Guide (TypeScript / Server-Side Attribution & Consent-Safe Analytics)

## 1. Canonical UTM Taxonomy, First-Party Capture & Event Deduplication

- Normalize and allowlist inbound UTM query keys (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`) into lowercase snake_case on the first landing request and persist both first-touch and last-touch attribution server-side.
- Generate a deterministic `event_id` (e.g., HMAC-SHA256 of `order_id + event_name`) shared identically by browser pixels and server-side Conversion APIs so ad platforms deduplicate conversions cleanly.
- Anchor revenue and purchase conversions exclusively to authoritative server-side payment/subscription webhooks rather than unreliable client thank-you pageviews.
- Strip tracking click IDs (`gclid`, `fbclid`, `ttclid`) cleanly from canonical URLs and internal logs while preserving them in scoped first-party session attribution records.
- Reject unknown or malformed UTM values into an explicit `unattributed` / `invalid_utm` audit bucket rather than polluting warehouse dimension tables with unbounded free-text cardinality.

## 2. Consent-Gated Telemetry, PII Minimization & Resilient Dispatch

- Evaluate explicit consent flags (`consent.analytics`, `consent.ads`) server-side BEFORE normalizing, hashing, or dispatching any conversion event to third-party ad endpoints.
- Never store raw customer contact identifiers inside attribution logs; normalize and SHA-256 hash match keys strictly in memory only when `consent.ads === true`.
- Queue outbound ad-platform CAPI deliveries asynchronously with idempotency keys, explicit HTTP timeouts, and dead-letter retries so marketing tags never block checkout latency.
- Run automated daily parity checks comparing authoritative billing ledger conversions against warehouse attribution rows and ad-network accepted-event counts (target variance <= 2%).
- Honor regional GPC (`Sec-GPC: 1`) and consent-revocation signals immediately by suppressing downstream ad-platform forwarding for revoked sessions.
