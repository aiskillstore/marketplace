---
name: website-brand-kit
description: "Extracts a brand kit from a website: logo, favicon and app icons, og:image, colors, fonts, company name, tagline and social links, one row per site. Use when an agent needs the visual identity of a company from its public website. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/website-brand-kit
  store-url: https://apify.com/xsi/website-brand-kit
  pricing-checked: "2026-12-25 10:38 Europe/Brussels"
---

# Website Brand Kit: Logo, Colors, Fonts & Socials

Apify Actor `xsi/website-brand-kit` by xsi. Store page: https://apify.com/xsi/website-brand-kit

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Extracts a brand kit from a website: logo, favicon and app icons, og:image, colors, fonts, company name, tagline and social links.

## When to use it

- An agent needs the logo, icons, colours, fonts, company name, tagline or social links of a website.
- A list of company websites must be turned into one brand-kit row per site.

## When not to use it

- The site is behind a login or a bot wall: bot walls are never bypassed, and such sites are free.
- The page has no usable brand signal: it is free and returns nothing usable.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/website-brand-kit` (it then appears as the tool `xsi--website-brand-kit`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/website-brand-kit"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/website-brand-kit",
  "input": {
    "urls": [
      "stripe.com",
      "github.com",
      "apify.com"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.16, read 2026-12-25) lists no required field. `urls` is the list of domains or full URLs; its prefill is `stripe.com`, `github.com`, `apify.com`. Other schema fields include `includeStylesheets` (default true), `includeManifest` (default true), `verifyAssets` (default true), `downloadAssets` (default false), `preferredSize` (default 0), `maxConcurrency` (default 10) and `requestTimeoutSecs` (default 20). The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~website-brand-kit/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~website-brand-kit`, `pricingInfos`) on 2026-12-25 10:38 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-07. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `brand-extracted` | Brand kit extracted | FREE $0.001 / BRONZE $0.0009 / SILVER $0.0008 / GOLD $0.0007 | One website whose public homepage loaded and returned at least one brand signal (logo, icon, colour, font, company name or company social profile), as one row. Invalid or duplicate inputs, unreachable sites, bot walls (never bypassed), HTTP errors, robots.txt refusals and pages with nothing usable are free. |

On the FREE plan, 1,000 websites with a brand kit cost $1. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Up to 5,000 URLs per run; duplicates and www. variants are removed for free (input schema).
- With `downloadAssets` true, the best logo and icon are saved in the run's key-value store and last as long as that storage is kept on the Apify account.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
