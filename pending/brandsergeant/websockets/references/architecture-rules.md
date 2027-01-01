# WebSockets — Detailed Architecture Guide (TypeScript / RFC 6455 Upgrade Auth, Ping/Pong Liveness, bufferedAmount Caps & Fanout)

## 1. Upgrade Handshake Security, Origin Allowlists & Frame Size Limits

- Validate the HTTP `Origin` header against an explicit allowlist during `upgrade` to stop Cross-Site WebSockets Hijacking (CSWSH), because browsers do not enforce CORS on WebSockets upgrades.
- Authenticate WebSockets upgrades using short-lived, single-use opaque tickets or validated session cookies during the HTTP upgrade before allocating socket state; never put long-lived bearer JWTs in query strings that leak into access logs.
- Configure strict `maxPayload` frame ceilings (e.g., `65536` bytes) and reject oversized or schema-invalid messages immediately with close code `1009` (Message Too Big) or `1008` (Policy Violation).
- Apply a per-connection sliding-window or leaky-bucket message rate limiter so a single noisy client cannot starve broadcast fanout loops.
- Disable `permessage-deflate` compression (or cap window bits + concurrency limits tightly) under high fanout because per-socket zlib contexts can consume 200-300 KB of RAM per connection.
- Authorize room/channel subscriptions per-topic after authentication and re-check tenant permissions whenever a token expires or membership revokes.
- Emit structured connection lifecycle metrics (`active_sockets`, `dropped_backpressure`, `ping_timeouts`, `auth_rejections`) for real-time capacity planning.

## 2. Ping/Pong Liveness Sweeps, Backpressure Eviction & Graceful Drain

- Run a server-side heartbeat interval that sends WebSockets `ping` frames and forcefully terminates (`terminate()`) any peer that fails to respond with `pong` within one heartbeat cycle.
- Check `socket.bufferedAmount` before every `send()`; if a slow consumer exceeds `maxBufferedBytes`, skip queuing more frames and close the stalled socket (`1008`) to protect process memory.
- Unregister sockets from every room `Set` inside both `close` and `error` listeners so disconnected clients never retain references in memory.
- During `SIGTERM` rolling deploys, stop accepting new upgrades, broadcast or issue close frame `1001` (`Going Away`), and stagger client reconnect backoff with jitter to prevent thundering herds.
- Scale multi-instance WebSocket rooms cleanly across nodes via Redis Pub/Sub or NATS fanout while keeping room membership indexes local to each gateway worker.
- Include monotonic sequence numbers or event cursors in broadcast envelopes so reconnecting clients can fetch missed deltas over HTTP before resuming live frames.
- Test reverse-proxy WebSocket idle timeouts (Nginx `proxy_read_timeout`, ALB idle timeout) to guarantee server heartbeat intervals fire well below proxy cutoffs.
