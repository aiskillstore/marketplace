# Mobile — Detailed Architecture Guide (TypeScript / Mobile Offline-First Outbox, Idempotency Keys & Adaptive Backoff Sync)

## 1. Transactional Outbox & Idempotent Cellular Retries

- Persist every user mutation to local durable storage with a client-generated `idempotencyKey` and monotonic sequence before attempting any network request so app termination never loses edits.
- Classify HTTP failures strictly into transient (network timeout, `408`, `429`, `5xx`) versus permanent (`400`, `403`, `409`, `422`) so permanent schema errors move immediately to a dead-letter queue instead of draining battery in infinite loops.
- Use capped exponential backoff with jitter (`baseDelayMs * 2^attempt`) and reset backoff counters only when reachability transitions from offline to online.
- Coalesce consecutive updates to the same entity key in the local outbox before flushing to cut cellular radio tail-energy wakeups on 4G/5G modems.
- Attach `If-Match` ETag or version vector headers on mutable resources so server conflict resolution surfaces explicit merge prompts rather than silent last-write-wins overwrites.

## 2. Cold-Start Budget, Secure Storage & Deep-Link Hardening

- Keep critical-path app startup under 500ms by deferring non-essential SDKs (analytics, crash breadcrumbs, feature flags) until after the first interactive frame renders.
- Store access and refresh tokens exclusively in OS hardware-backed secure enclaves (iOS Keychain / Android Keystore) and serialize concurrent `401` session refreshes through a single shared mutex promise.
- Validate every Universal Link / App Link payload against an explicit route allowlist and parameter schema before navigating, guarding against open-redirect and auth-bypass deep links.
- Enforce response size and cache TTL limits on disk caches so offline storage never triggers OS storage-eviction penalties.
- Log sync queue depth, retry distribution, and dead-letter counts as structured client metrics to catch silent mobile regressions across OS updates.
