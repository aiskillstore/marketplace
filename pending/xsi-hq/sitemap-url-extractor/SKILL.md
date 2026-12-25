---
name: sitemap-url-extractor
description: "Extracts every URL of a website from its sitemaps: robots.txt discovery, nested sitemap indexes, .gz, text sitemaps, RSS/Atom, hreflang, images, news and lastmod, with filters by path or lastmod and an optional live HTTP status check. Use when an agent needs the list of pages of a site. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/sitemap-url-extractor
  store-url: https://apify.com/xsi/sitemap-url-extractor
  pricing-checked: "2026-12-25 10:27 Europe/Brussels"
---

# Sitemap URL Extractor: All URLs, Lastmod & Status

Apify Actor `xsi/sitemap-url-extractor` by xsi. Store page: https://apify.com/xsi/sitemap-url-extractor

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Extract every URL of a website from its sitemaps: robots.txt discovery, nested indexes, .gz, text, RSS/Atom, hreflang, images, news. Filter by path or lastmod. Optional live HTTP status check.

## When to use it

- An agent needs the list of pages a site publishes in its sitemaps, with lastmod when present.
- A site audit needs each sitemap URL with its live HTTP status, redirect target and indexable flag (`checkStatus`).

## When not to use it

- The site has no readable sitemap and you need a full crawl: by default the Actor returns a free no-sitemap row; `homepageLinksFallback` only adds the same-site links of the home page.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/sitemap-url-extractor` (it then appears as the tool `xsi--sitemap-url-extractor`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/sitemap-url-extractor"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/sitemap-url-extractor",
  "input": {
    "urls": [
      "docs.apify.com"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.12, read 2026-12-25) lists no required field. `urls` accepts a domain, a sitemap URL or a robots.txt URL; its prefill is `docs.apify.com`. The example uses only fields from that schema. Other schema fields include `maxUrlsPerSite`, `checkStatus`, `homepageLinksFallback`, `includePatterns`, `excludePatterns`, `lastmodSince` and `sameSiteOnly`.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~sitemap-url-extractor/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~sitemap-url-extractor`, `pricingInfos`) on 2026-12-25 10:27 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-09. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `url` | URL returned | FREE $0.0002 / BRONZE $0.00015 / SILVER $0.0001 / GOLD $0.00008 | One unique page URL returned from the sitemaps (with lastmod, hreflang, images, news data when present). Sites without a readable sitemap, unreachable sites, invalid input, duplicates and URLs removed by your filters are free. |
| `url-checked` | URL returned + status checked | FREE $0.0005 / BRONZE $0.0003 / SILVER $0.0002 / GOLD $0.0001 | Replaces "URL returned" when "Check status" is on: the URL plus its live HTTP status, redirect target, X-Robots-Tag and indexable flag (HEAD, with GET fallback when HEAD is refused). Never charged together with "URL returned". |

On the FREE plan, 1,000 `url` events cost $0.20, and 1,000 `url-checked` events cost $0.50. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Up to 500 sites, sitemaps or robots.txt URLs per run (input schema).
- `maxUrlsPerSite` defaults to 5,000: each site stops at that many URLs.
- `checkStatus` is off by default. Paths disallowed by robots.txt are not requested.
- `sameSiteOnly` defaults to true: URLs on other domains are dropped, subdomains of the site are kept.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
