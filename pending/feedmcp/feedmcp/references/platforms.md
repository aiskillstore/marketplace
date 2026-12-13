# FeedMCP Western Social & Ad Library Endpoint Reference

Verified against `https://feedmcp.com/openapi.json`. All `GET` endpoints accept optional `view`, `X-Max-Price`, and `Idempotency-Key` headers. Failed calls cost `$0.00`.

## YouTube

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/youtube/videos/search` | `$0.002` | `keyword`, `time`, `country`, `language`, `cursor` | Search public videos without the 100-search/day official quota wall |
| `/v1/youtube/videos/get` | `$0.002` | `id` or `url` | Video details, stats, description, tags |
| `/v1/youtube/videos/transcript/get` | `$0.006` | `id` or `url`, `language` | Full timed transcript from YouTube captions |
| `/v1/youtube/videos/comments/list` | `$0.002` | `id`, `sort`, `cursor` | Top-level video comments |
| `/v1/youtube/videos/comments/replies/list` | `$0.002` | `token`, `cursor` | Nested comment replies |
| `/v1/youtube/channels/search` | `$0.002` | `keyword`, `cursor` | Search YouTube channels |
| `/v1/youtube/channels/get` | `$0.002` | `id` | Channel profile and metrics |
| `/v1/youtube/channels/videos/list` | `$0.002` | `id`, `cursor` | Channel uploads list |

## X (Twitter)

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/x/posts/search` | `$0.005` | `keyword`, `sort`, `cursor` | Top or latest post search |
| `/v1/x/posts/get` | `$0.002` | `id` or `url` | Single post details |
| `/v1/x/posts/thread/list` | `$0.0003/item` (`$0.0003–$0.015`) | `id` or `url`, `cursor` | Full conversation thread |
| `/v1/x/posts/replies/list` | `$0.002` | `id`, `cursor` | Replies to a post |
| `/v1/x/posts/quotes/list` | `$0.0003/item` (`$0.0003–$0.006`) | `id` or `url`, `cursor` | Quote posts |
| `/v1/x/posts/article/get` | `$0.002` | `id` or `url` | Long-form X Article text |
| `/v1/x/posts/transcript/get` | `$0.006` | `id` or `url` | Video post transcript (captions + AI transcription up to 2 min) |
| `/v1/x/users/get` | `$0.002` | `id` | User profile |
| `/v1/x/users/posts/list` | `$0.002` | `id`, `cursor` | User timeline posts |
| `/v1/x/lists/posts/list` | `$0.002` | `id`, `cursor` | Posts from a public X List |
| `/v1/x/communities/posts/list` | `$0.002` | `id`, `sort`, `cursor` | Posts from a public X Community |
| `/v1/x/trends/list` | `$0.009` | `country` | Trending topics by country |

## Instagram

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/instagram/reels/search` | `$0.003` | `keyword`, `cursor` | Keyword search across public Reels |
| `/v1/instagram/hashtags/posts/list` | `$0.003` | `keyword`, `sort`, `cursor` | Public posts under a hashtag |
| `/v1/instagram/posts/get` | `$0.003` | `id` or `url` | Single post/Reel details |
| `/v1/instagram/posts/transcript/get` | `$0.006` | `id` or `url` | Spoken Reel transcript (captions + AI transcription up to 2 min) |
| `/v1/instagram/posts/comments/list` | `$0.003` | `id` or `url`, `sort`, `cursor` | Post comments |
| `/v1/instagram/posts/comments/replies/list` | `$0.003` | `id`, `post_id`, `cursor` | Nested comment replies |
| `/v1/instagram/users/get` | `$0.002` | `id` | Public account profile |
| `/v1/instagram/users/posts/list` | `$0.003` | `id`, `cursor` | Public account posts |
| `/v1/instagram/users/search` | `$0.004` | `keyword` | Search public Instagram accounts |

## TikTok & TikTok Shop

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/tiktok/videos/search` | `$0.002` | `keyword`, `sort`, `time`, `region`, `cursor` | Regional video search |
| `/v1/tiktok/videos/get` | `$0.002` | `id` or `url` | Video metadata and stats |
| `/v1/tiktok/videos/transcript/get` | `$0.006` | `url`, `language` | Spoken transcript (captions + AI transcription up to 2 min) |
| `/v1/tiktok/videos/comments/list` | `$0.002` | `id`, `limit`, `cursor` | Video comments |
| `/v1/tiktok/videos/comments/replies/list` | `$0.002` | `id`, `post_id`, `cursor` | Nested comment replies |
| `/v1/tiktok/trends/list` | `$0.002` | — | TikTok trending searches |
| `/v1/tiktok/users/get` | `$0.002` | `id` | Creator profile |
| `/v1/tiktok/users/videos/list` | `$0.002` | `id`, `limit`, `cursor` | Creator videos |
| `/v1/tiktok/shop/products/search` | `$0.004` | `keyword`, `country`, `cursor` | Search TikTok Shop products |
| `/v1/tiktok/shop/products/get` | `$0.004` | `id` or `url`, `country` | TikTok Shop product details |
| `/v1/tiktok/shop/products/reviews/list` | `$0.004` | `id` or `url`, `country`, `cursor` | Verified buyer reviews |
| `/v1/tiktok/shop/sellers/products/list` | `$0.004` | `id` or `url`, `sort`, `country`, `cursor` | Seller catalog |

## LinkedIn (Public Data Only — No Login Required)

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/linkedin/posts/search` | `$0.004` | `keyword`, `time`, `cursor` | Public post search |
| `/v1/linkedin/posts/get` | `$0.004` | `url` or `id` | Public post details |
| `/v1/linkedin/posts/transcript/get` | `$0.006` | `id` or `url` | LinkedIn video transcript |
| `/v1/linkedin/companies/get` | `$0.004` | `id` | Public company page |
| `/v1/linkedin/companies/posts/list` | `$0.004` | `id`, `cursor` | Company updates |
| `/v1/linkedin/users/get` | `$0.004` | `id` | Public personal profile |

## Reddit

| Endpoint | Price | Key Params | Purpose |
| --- | --- | --- | --- |
| `/v1/reddit/posts/search` | `$0.004` | `keyword`, `sort`, `time`, `cursor` | Sitewide keyword search |
| `/v1/reddit/subreddits/posts/list` | `$0.004` | `id`, `sort`, `time`, `cursor` | Subreddit feed (`hot`, `new`, `top`, `rising`) |
| `/v1/reddit/posts/get` | `$0.004` | `url` or `id` | Post content & metadata |
| `/v1/reddit/posts/comments/list` | `$0.004` | `url` or `id`, `cursor` | Top-level post comments |
| `/v1/reddit/posts/transcript/get` | `$0.006` | `id` or `url`, `language` | Reddit video captions |
| `/v1/reddit/subreddits/get` | `$0.004` | `id` | Subreddit metadata |

## 4 Public Ad Libraries (Normalized Schema)

| Platform | Endpoint | Price | Key Params |
| --- | --- | --- | --- |
| **Meta Ad Library** | `/v1/meta/ads/search` | `$0.004` | `keyword`, `country`, `status`, `media`, `sort` |
| **Meta Ad Library** | `/v1/meta/advertisers/search` / `/v1/meta/advertisers/ads/list` | `$0.004` | `keyword` / `id`, `country`, `status`, `media` |
| **Meta Ad Transcript** | `/v1/meta/ads/transcript/get` | `$0.006` | `id` or `url` |
| **Google Ads Transparency** | `/v1/google/advertisers/search` / `/v1/google/advertisers/ads/list` | `$0.004` | `keyword`, `country` / `id`, `domain`, `country`, `format` |
| **LinkedIn Ad Library** | `/v1/linkedin/ads/search` / `/v1/linkedin/ads/get` | `$0.004` | `keyword`, `company`, `country`, `cursor` |
| **TikTok EU Ads Library** | `/v1/tiktok/ads/search` / `/v1/tiktok/ads/get` | `$0.004` | `keyword`, `advertiser`, `country`, `cursor` |

For the full 193-endpoint catalog (including Threads, Telegram, Pinterest, Facebook, Xiaohongshu/RedNote, Douyin, WeChat, Bilibili, Weibo, Zhihu), call `GET https://api.feedmcp.com/v1/catalog/search?q=<query>` for free or view `https://feedmcp.com/apis/`.
