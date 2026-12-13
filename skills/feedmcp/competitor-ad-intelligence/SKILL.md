---
name: competitor-ad-intelligence
description: >
  Run structured competitor ad intelligence sweeps across Meta Ad Library,
  Google Ads Transparency Center, LinkedIn Ad Library, and TikTok European Ads
  Library using FeedMCP (MCP or REST API), including spoken transcripts of top
  Meta video ads. Use when the user asks to research competitor ads, audit paid
  creative hooks, check what ads a brand or domain is running, or compare paid
  positioning across Meta, Google, LinkedIn, and TikTok.
---

# Competitor Ad Intelligence (4 Ad Libraries via FeedMCP)

Sweep active paid creatives from **Meta Ad Library**, **Google Ads Transparency Center**, **LinkedIn Ad Library**, and **TikTok European Ads Library** under one normalized JSON schema.

## Prerequisites

- **MCP mode**: Connected to `https://api.feedmcp.com/mcp` (`find`, `describe`, `call`, `account`).
- **REST mode**: `FEEDMCP_API_KEY` set in the environment. Always pass `X-Max-Price` and `Idempotency-Key`.

## Standard Sweep Workflow (~`$0.02–$0.04` total)

### Step 1: Identify Advertiser & Pull Active Creatives Across All 4 Libraries

Execute up to 4 searches (`$0.004/call`, `max_price: "0.004"`):

1. **Meta Ad Library**:
   - Search by brand keyword: `/v1/meta/ads/search` (`keyword`, `country`, `status="ACTIVE"`)
   - Or resolve exact Page ID first via `/v1/meta/advertisers/search` → `/v1/meta/advertisers/ads/list`
2. **Google Ads Transparency Center**:
   - Query directly by competitor domain: `/v1/google/advertisers/ads/list` (`domain="competitor.com"`, `country="US"`)
   - Or search advertiser name first via `/v1/google/advertisers/search`
3. **LinkedIn Ad Library** *(especially strong for B2B SaaS)*:
   - `/v1/linkedin/ads/search` (`keyword` or `company`, `country="US"`)
4. **TikTok European Ads Library** *(for EU/UK consumer & DTC brands)*:
   - `/v1/tiktok/ads/search` (`keyword` or `advertiser`, `country="GB"` / `"DE"` / `"FR"`)

### Step 2: Transcribe Top Winning Video Ads (Optional, `$0.006/call`)

For the 2–3 longest-running or highest-signal Meta video ads, extract the spoken script via:
- `/v1/meta/ads/transcript/get` (`id` or `url`, `max_price: "0.006"`). Failed/silent ads cost `$0.00`.

### Step 3: Deliver a Structured Creative Teardown

Output a concise report organized by:
1. **Channel Mix**: Which ad libraries are active, ad count per channel, and creative formats (video vs static vs text).
2. **Core Messaging & Offers**: Recurring headlines, CTAs, pricing/discount hooks, and social proof claims.
3. **Winning Video Hooks** *(when transcripts are pulled)*: First-3-second opening hook, pain point framed, and CTA.
4. **Positioning Gaps**: Angles the competitor is NOT running that the user's product can exploit.
5. **Actual Spend Summary**: List exact endpoints called and total USD cost.
