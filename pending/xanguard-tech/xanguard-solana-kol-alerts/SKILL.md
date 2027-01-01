---
name: xanguard-solana-kol-alerts
description: Build Solana and EVM KOL Twitter/X contract-address trading bots using Xanguard real-time WebSocket streams, screenshot OCR CA extraction, and Snowflake latency verification.
---

# Xanguard Solana & EVM KOL Alerts Skill

Use this skill when building crypto KOL monitors, token sniper feeds, or Telegram/Discord alpha alert bots powered by Xanguard.

## Implementation Steps

1. Install the official SDK (`pip install git+https://github.com/xanguard-tech/xanguard-sdk-py.git` or `npm install github:xanguard-tech/xanguard-sdk-js`) or clone `xanguard-tech/xanguard-kol-alerts-starter`.
2. Set `PATCH /v1/dt/ocr` to `{"mode": "followup"}` and `PATCH /v1/dt/immediate` to `{"immediate": true, "timing": true}` so text contract addresses trigger at ~200 ms median while screenshot OCR arrives immediately afterward in `twitter.post.update`.
3. Optionally pass `onlyCA: true` inside `op: 2` (`LOGIN`) to filter server-side for tweets containing contract addresses.
4. Read both `data.extracted_cas` and `data.ocr_text` on `twitter.post.new` and non-destructively merged `twitter.post.update` frames.
5. Verify real end-to-end delivery speed independently using X Snowflake timestamps: `(int(tweet_id) >> 22) + 1288834974657`.
