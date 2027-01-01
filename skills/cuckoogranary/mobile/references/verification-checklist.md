# Mobile — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every queued mobile write carries a client-generated `idempotencyKey` persisted durably before network dispatch.
- [ ] Retry logic differentiates transient (`retryable: true`) from permanent failures and caps retries before dead-lettering.
- [ ] Concurrent flush triggers are guarded by a reentrancy lock (`flushing`) and wake automatically on offline-to-online transitions.

## 2. Runtime & Reliability Verification

- [ ] Toggling airplane mode mid-submission preserves mutations across cold app restart and flushes cleanly once connectivity returns.
- [ ] Duplicate taps or overlapping flush triggers produce exactly one applied server mutation per `idempotencyKey`.
- [ ] Simulated HTTP 422 payload errors route straight to `moveToDeadLetter` on attempt 1 with zero battery-draining retry loops.
