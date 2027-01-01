---
name: xanguard-twitter-stream
description: Integrate Xanguard sub-second real-time Twitter/X WebSocket streaming, deleted-tweet recovery, follow/profile alerts, image OCR, REST lookups, and drop-in twitterapi.io migration.
---

# Xanguard Real-Time Twitter/X Stream Skill

Use this skill whenever writing or debugging a real-time Twitter/X WebSocket consumer, REST integration, or migration from discontinued `twitterapi.io` using Xanguard (`https://api.xanguard.tech`).

## Mandatory Protocol Invariants

1. **WebSocket URL:** `wss://api.xanguard.tech/v1/dt/realtime/ws` (native multi-event stream) or `wss://api.xanguard.tech/twitter/tweet/websocket` (`twitterapi.io` drop-in with `x-api-key` upgrade header).
2. **Native Handshake:** Wait for `op: 10` (`HELLO`), send `op: 2` (`LOGIN`) as a text frame within 15s (`{"op":2,"d":{"api_key":"dt_..."}}`), then send `op: 1` (`{"op":1}`) every `heartbeat_interval` ms (`30000` ms).
3. **REST Headers Only:** Send `Authorization: Bearer dt_...` or `X-API-Key: dt_...`. Never pass `?api_key=` in REST URLs (`401 key_in_query`).
4. **Cursor Prefix:** On native WS `LOGIN`, `since_id` must carry the `evt_` prefix (e.g. `evt_1900000000000000001`). Advance cursor only on `twitter.post.new` matching `^evt_\d+$`.
5. **Reconnect Replay:** Enable `PATCH /v1/dt/late-delivery` with `{"enabled":true}` if the client needs tweet replay older than 30 seconds (up to 15 minutes on reconnect + 24h recovery).
6. **Disconnect Handling:** Branch on `d.code` (never `d.reason`). Stop on fatal auth codes (`key_missing`, `key_malformed`, `key_unknown`, `key_expired`, `key_deactivated`, `login_invalid`, `subscription_expired`); sleep `d.retry_after` on `key_blocked`, `ip_blocked`, or `too_many_connections`.
7. **Deduplication & Merge:** Dedupe `twitter.post.new` on `event_id`; merge `twitter.post.update` non-destructively; dedupe follow/follower events on `event_id:data.id`; dedupe `twitter.tweet.deleted` on `event_id:data.tweet_id` (skip dedupe if `tweet_id` is `null`).
