# WebSockets — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] HTTP `upgrade` verifies `Origin` against an explicit allowlist and authenticates using short-lived tickets instead of query-string JWTs.
- [ ] Inbound messages enforce strict `maxPayload` byte caps (`1009`) and per-connection rate ceilings (`1008`).
- [ ] Broadcast loops inspect `socket.bufferedAmount <= maxBufferedBytes` and evict slow consumers before queuing unbounded buffers.
- [ ] Server heartbeat sweeps send `ping`, clear liveness flags, and call `terminate()` on silent peers after one missed interval.
- [ ] Socket cleanup removes every room membership and deletes empty room `Set` entries to prevent unbounded memory retention.

## 2. Runtime & Reliability Verification

- [ ] Simulating a stalled peer with `bufferedAmount > maxBufferedBytes` closes the peer with `1008` without delaying healthy room members.
- [ ] Failing to reply to `ping` triggers `terminate()` and room removal on the subsequent `sweepHeartbeats()` cycle.
- [ ] Rejecting an unlisted `Origin` header aborts the upgrade before registering any peer state or room allocation.
