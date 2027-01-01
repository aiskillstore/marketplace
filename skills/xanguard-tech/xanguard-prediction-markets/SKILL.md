---
name: xanguard-prediction-markets
description: Configure Xanguard sub-second Twitter/X WebSocket feeds for Polymarket, Kalshi, and sports news trading bots with zero-wait immediate delivery, retracted-news deletes, and tweet-count replay.
---

# Xanguard Prediction Markets & Sports News Skill

Use this skill when building Polymarket, Kalshi, macro news, or sports injury-report bots on top of Xanguard's B2B WebSocket API.

## Low-Latency Configuration Steps

1. Enable zero-wait immediate delivery and server timestamps: `PATCH /v1/dt/immediate` with `{"immediate": true, "timing": true}`.
2. Set OCR to `"followup"` (for zero-delay text + async injury screenshot OCR) or `"off"` (text-only speed): `PATCH /v1/dt/ocr` with `{"mode": "followup"}`.
3. For tweet-count markets, enable `late_delivery`: `PATCH /v1/dt/late-delivery` with `{"enabled": true}` so reconnects replay missed posts up to 15 minutes.
4. Listen for `twitter.tweet.deleted` to detect retracted breaking news and avoid trading on invalidated announcements.
5. Reconnect active WebSockets after changing stream settings, and measure server latency (`received_at - created_at`) separately from transatlantic wire transit (`local_now - sent_at`).
