---
name: social-listening-research
description: >
  Monitor live public discussions, threads, comments, and buyer reviews across
  Reddit, X (Twitter), YouTube, LinkedIn, Instagram, and TikTok (+ TikTok Shop)
  using FeedMCP (MCP or REST API) to uncover user pain points, competitor
  complaints, feature requests, and emerging trends. Use when the user asks for
  social listening, Reddit/X sentiment research, competitor complaint mining,
  product discovery from user comments, or multi-platform trend tracking.
---

# Multi-Platform Social Listening & Pain-Point Mining (via FeedMCP)

Collect real, citable public user feedback across **Reddit, X, YouTube, LinkedIn, Instagram, and TikTok** with hard per-call budget ceilings and zero social-login risk.

## Endpoint Playbook

| Source | Discovery Endpoint | Deep-Dive Endpoint | Typical Price |
| --- | --- | --- | --- |
| **Reddit** | `/v1/reddit/posts/search` or `/v1/reddit/subreddits/posts/list` | `/v1/reddit/posts/comments/list` | `$0.004/call` |
| **X (Twitter)** | `/v1/x/posts/search` | `/v1/x/posts/thread/list` · `/v1/x/posts/quotes/list` | `$0.005` / `$0.0003/item` |
| **YouTube** | `/v1/youtube/videos/search` | `/v1/youtube/videos/comments/list` | `$0.002/call` |
| **LinkedIn** | `/v1/linkedin/posts/search` · `/v1/linkedin/companies/posts/list` | `/v1/linkedin/posts/get` | `$0.004/call` |
| **TikTok Shop** | `/v1/tiktok/shop/products/search` | `/v1/tiktok/shop/products/reviews/list` | `$0.004/call` |
| **Instagram** | `/v1/instagram/reels/search` · `/v1/instagram/hashtags/posts/list` | `/v1/instagram/posts/comments/list` | `$0.003/call` |

## Execution Rules

1. **Start wide, go deep selectively**: Run 1 search per target platform first, rank posts by comment count/engagement/recency, and only pull full comment threads on the top 2–4 discussions.
2. **Guard variable-priced X calls**: `/v1/x/posts/thread/list` and `/v1/x/posts/quotes/list` bill per returned item (`$0.0003/item`). Always set `max_price: "0.015"` (threads) or `"0.006"` (quotes) so costs stay bounded.
3. **Cite verbatim evidence**: Every pain point or complaint cluster in the final summary must include:
   - Frequency / platform distribution
   - 1–2 short verbatim user quotes
   - Direct public URLs to the original Reddit/X/YouTube/LinkedIn threads
4. **Separate signal from noise**: Group findings into **Pricing/Billing Complaints**, **Missing Features**, **Reliability/UX Friction**, and **Switching Triggers** (what caused users to leave a competitor).
