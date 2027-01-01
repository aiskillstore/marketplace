---
name: xanguard
description: "Integrate Xanguard's sub-second Twitter/X WebSocket and B2B REST API for live posts, deletes, follows, profile changes, image OCR, reconnect replay, and live latency telemetry."
version: "1.1.1"
author: Xanguard
license: MIT
category: api-development
tags: [twitter, x, websocket, rest-api, real-time, mcp, prediction-markets, crypto]
allowed-tools: [xanguard_live_latency, xanguard_status, xanguard_list_targets, xanguard_add_target, xanguard_remove_target, xanguard_configure_stream, xanguard_lookup_profile, xanguard_get_tweet]
---

# Xanguard Real-Time Twitter/X API

## Overview

Guide and MCP toolset for integrating Xanguard's sub-second B2B Twitter/X WebSocket and REST API (`https://api.xanguard.tech`, `wss://api.xanguard.tech`). Covers real-time posts, replies, quotes, reposts, deleted-tweet recovery, follow/unfollow events, new-follower alerts, profile updates, configurable image OCR, reconnect replay, and live profile or tweet lookups.

Xanguard runs on proprietary real-time infrastructure. Live measured B2B WebSocket 7-day telemetry (as of 01/01/2027 13:01 UTC at `https://xanguard.tech/speed.json`): median `199 ms` (`p25 170 ms`, `p90 346 ms`, `p95 424 ms`, `p99 611 ms`, `99.9%` under 1 second across `228,677` events, `100.0%` 90-day uptime with `0` incidents).

## Prerequisites

1. Node.js 18+ to run `@xanguard/mcp-server` over stdio or Streamable HTTP.
2. Zero API key is needed to inspect live latency and uptime via `xanguard_live_latency`.
3. For watchlist management, stream configuration, and lookups, obtain an active Xanguard B2B API key (`dt_` prefix; flat-rate plans start at `$49/mo` for 10 tracked handles, `$99/mo` for 25, `$129/mo` for 50, up to `10,000` handles; free 24-hour evaluation keys are available via `@Xanguard_Support_bot` or `https://xanguard.tech/contact/`).
4. Always load the key from the `XANGUARD_API_KEY` environment variable; never hardcode or commit keys.
5. Authenticate REST requests via `Authorization: Bearer <KEY>` or `X-API-Key: <KEY>` headers only (never `?api_key=`, which returns HTTP `401 key_in_query`).

## Installation

Run directly over stdio with `npx`:

```bash
npx -y github:xanguard-tech/xanguard-mcp-server
```

Configure in Claude Desktop, Claude Code, Cursor, or any MCP-compatible client:

```json
{
  "mcpServers": {
    "xanguard": {
      "command": "npx",
      "args": ["-y", "github:xanguard-tech/xanguard-mcp-server"],
      "env": {
        "XANGUARD_API_KEY": "dt_your_key_here"
      }
    }
  }
}
```

Or run locally over Streamable HTTP (`http://127.0.0.1:8788/mcp`):

```bash
node dist/index.js --http --port 8788
```

## Tools

1. `xanguard_live_latency` (no auth required): Fetch live hourly B2B WebSocket percentiles (`p25`/`p50`/`p90`/`p95`/`p99`), sample counts, and 90-day uptime from `https://xanguard.tech/speed.json`.
2. `xanguard_status`: Check B2B subscription status, tracked handle count, `max_handles`, active modules, `ocr_mode`, `late_delivery`, `immediate`, `timing`, and REST credit balance.
3. `xanguard_list_targets`: List all public Twitter/X handles currently monitored on your B2B stream.
4. `xanguard_add_target`: Add a public Twitter/X handle to your real-time watchlist (`handle`, optional `client_ref`).
5. `xanguard_remove_target`: Remove a Twitter/X handle from your watchlist.
6. `xanguard_configure_stream`: Update `ocr_mode` (`inline`, `followup`, or `off`), `late_delivery`, `immediate`, and `timing`.
7. `xanguard_lookup_profile`: Look up live public Twitter/X profile metadata by handle or numeric user ID.
8. `xanguard_get_tweet`: Fetch a public Twitter/X post by numeric tweet ID.

## Instructions

1. **Native WebSocket lifecycle (`wss://api.xanguard.tech/v1/dt/realtime/ws`):**
   1. Wait for `op: 10` (`HELLO`) with `d.heartbeat_interval` (`30000` ms).
   2. Within 15 seconds, send `op: 2` (`LOGIN`) with `{"api_key": "<KEY>"}` and optional `since_id` (must carry the `evt_` prefix, for example `evt_1900000000000000001`).
   3. Wait for `op: 4` (`READY`), then send `op: 1` heartbeats every `heartbeat_interval` (server answers `op: 11`).
   4. Handle `op: 0` events: `twitter.post.new`, `twitter.post.update` (merge non-destructively into the matching `twitter.post.new` record by `event_id`), `twitter.tweet.deleted`, `twitter.following.new`, `twitter.following.removed`, `twitter.follower.new`, and `twitter.profile.update`.
2. **Reconnect replay (`late_delivery`):**
   1. Replayed tweets older than 30 seconds are skipped on reconnect unless `late_delivery` is enabled via `xanguard_configure_stream` (`late_delivery: true`) or `PATCH /v1/dt/late-delivery`.
   2. Advance `since_id` only on `twitter.post.new` frames whose `event_id` starts with `evt_` (never on `twitter.post.update`, `evt_del_*`, or `evt_sp_*`).
3. **Deduplication:**
   1. Posts: deduplicate by `event_id`.
   2. Follow/unfollow/follower events: deduplicate by `event_id + ":" + data.id`.
   3. Deleted tweets: deduplicate by `event_id + ":" + data.tweet_id` only when `data.tweet_id` is non-null.

## Output

Confirm connection health by verifying `op: 4` (`READY`) on WebSocket and HTTP `200 OK` with `{"ok": true}` on `GET /v1/dt/status`. For latency benchmarks, exclude `replayed`, `delayed`, and `twitter.post.update` frames, and compare against `https://xanguard.tech/speed.json`.

## Examples

Zero-key live telemetry check:

```text
User request: Check Xanguard's live B2B WebSocket detection speed and 90-day uptime.
Tool call: xanguard_live_latency({})
Expected result: Returns live speed.json JSON with 24h and 7d percentiles (p25, p50, p90, p95, p99), sample volume, and 90-day uptime.
```

Configure lowest-latency stream and add a handle:

```text
User request: Enable immediate delivery with followup OCR and late_delivery replay, then add elonmusk to the watchlist.
Tool calls:
1. xanguard_configure_stream({"ocr_mode": "followup", "late_delivery": true, "immediate": true, "timing": true})
2. xanguard_add_target({"handle": "elonmusk"})
Expected result: Updates B2B stream settings and confirms elonmusk is added to the active watchlist.
```

## Troubleshooting

1. **Always branch WebSocket disconnects on `d.code` (never `d.reason`).**
2. **Fatal codes (stop reconnecting):** `key_missing`, `key_malformed`, `key_unknown`, `key_expired`, `key_deactivated`, `login_invalid`, `subscription_expired`.
3. **Temporary backoff codes (sleep `d.retry_after` seconds):** `key_blocked`, `ip_blocked`, `too_many_connections`.
4. **Handshake IP block protection:** 5 failed handshakes within 60 seconds (wrong/empty key, malformed `LOGIN`, 15-second `login_timeout`, or non-text frame before `LOGIN`) trigger a 1-hour IP block.
5. **HTTP `401 key_in_query`:** Move the API key from query parameters to `Authorization: Bearer` or `X-API-Key` headers.
6. **OCR mode `off` caveat:** Setting `ocr_mode: "off"` also disables Phase-2 media recovery when an initial alert arrives with empty `media`; use `followup` for zero-delay text plus async OCR.

## Resources

1. Xanguard Platform: `https://xanguard.tech`
2. B2B API Overview: `https://xanguard.tech/b2b/`
3. Prediction Markets Guide: `https://xanguard.tech/b2b/prediction-markets/`
4. B2B Documentation: `https://docs.xanguard.tech/b2b/`
5. OpenAPI Specification: `https://docs.xanguard.tech/openapi.json`
6. Live Latency and Uptime Telemetry: `https://xanguard.tech/speed/`
7. GitHub Repository: `https://github.com/xanguard-tech/xanguard-mcp-server`
