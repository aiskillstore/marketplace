---
name: feedmcp
description: >
  Fetch live public social media data, video transcripts, comments, and ad
  library creatives through FeedMCP's hosted 4-tool OAuth MCP server
  (https://api.feedmcp.com/mcp) or unified pay-per-call REST API. Covers
  YouTube, X (Twitter), Instagram, TikTok (plus TikTok Shop), LinkedIn, Reddit,
  Meta Ad Library, Google Ads Transparency Center, LinkedIn Ad Library, TikTok
  European Ads Library, Threads, Telegram, Pinterest, and cross-border platforms
  (Xiaohongshu/RedNote, Douyin, WeChat) without social logins or browser cookies.
  Use when the user mentions FeedMCP, wants live public social media posts,
  profiles, comments, video transcripts, or competitor ads, needs code calling
  FeedMCP's REST API or SDKs, or wants to query multiple social platforms with
  strict spend guardrails.
---

# FeedMCP — Social Media & Ad Library Data (MCP + REST API)

FeedMCP normalizes **193 public-data endpoints across 21 platforms** behind **4 compact MCP meta-tools** (`find`, `describe`, `call`, `account`) and a 1:1 **REST API** (`https://api.feedmcp.com`).

- **Public data only**: No LinkedIn/X/Instagram/TikTok logins, no browser cookies, no Playwright.
- **Pay-per-call guardrails**: Pure pay-per-call starting at `$0.0003` (`$0/mo` minimum), `$0.00` on failed calls/timeouts/404s/missing captions, hard per-call ceiling via `max_price` / `X-Max-Price`, and free 24-hour replay via `idempotency_key` / `Idempotency-Key`.
- **Full endpoint catalog & prices**: See [references/platforms.md](references/platforms.md) or query the live catalog for free.

---

## Mode A: When the FeedMCP MCP Server Is Connected

Prefer the 4 MCP tools whenever `feedmcp` is configured in the client (`https://api.feedmcp.com/mcp`):

1. **`find` *(free)*** — Search the 193-endpoint catalog in plain English (e.g., `"youtube video transcript"`, `"linkedin ad library"`, `"reddit post search"`). Returns exact endpoint IDs and USD unit prices.
2. **`describe` *(free)*** — Fetch exact parameter names, types, normalized response fields, and an example call for one endpoint before calling it.
3. **`call` *(billed only on success)*** — Execute one endpoint. Always pass:
   - `max_price`: Hard USD cap (e.g., `"0.006"` for transcripts, `"0.004"` for Reddit/LinkedIn/Ad Libraries, `"0.002"` for YouTube/TikTok).
   - `idempotency_key`: Deterministic UUID/slug per logical request so retries within 24h are free.
4. **`account` *(free)*** — Check remaining balance and spend against the key's cap before running multi-step sweeps.

---

## Mode B: Calling the REST API Directly (Scripts & Automation)

### 1. Resolve Credentials Safely

Never print, log, or hardcode API keys in code or transcripts.

1. Check `FEEDMCP_API_KEY` in the environment (starts with `fmk_live_`).
2. Catalog discovery works **without any API key**:
   ```bash
   curl -s "https://api.feedmcp.com/v1/catalog/search?q=reddit+comments"
   ```
3. If `FEEDMCP_API_KEY` is missing and a paid call is required, instruct the user to create a spend-capped key at `https://feedmcp.com/console/` (new email signups include `$0.10` free trial credit, no credit card required) and export `FEEDMCP_API_KEY`.

### 2. Standard Safe Request Pattern

Every live REST request should include `Authorization`, `X-Max-Price`, and `Idempotency-Key`:

```bash
curl -sG "https://api.feedmcp.com/v1/youtube/videos/search" \
  -H "Authorization: Bearer $FEEDMCP_API_KEY" \
  -H "X-Max-Price: 0.002" \
  -H "Idempotency-Key: yt-search-demo-001" \
  --data-urlencode "keyword=mcp server tutorial"
```

### 3. Official Zero-Dependency SDKs & OpenAPI

- **Python**: `pip install feedmcp-sdk`
- **TypeScript / Node**: `npm install feedmcp`
- **OpenAPI 3.1 Spec**: `https://feedmcp.com/openapi.json`

---

## Execution Guardrails

1. **Always discover first**: If unsure of an endpoint path or parameter name, call `find` + `describe` (or `GET /v1/catalog/search`) — both are free.
2. **Always estimate before bulk pagination**: Before fetching >5 pages or >10 videos, report the estimated call count and USD cost to the user and cap each request with `max_price` / `X-Max-Price`.
3. **Never promise behind-login data**: FeedMCP reads public data only (no private accounts, no DMs, no logged-in LinkedIn inbox scraping).
4. **Verify failure billing**: Failed responses (`4xx`, `5xx`, timeouts, or videos without transcripts) return `charged: false` (`$0.00`).
