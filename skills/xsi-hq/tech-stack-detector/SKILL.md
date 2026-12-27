---
name: tech-stack-detector
description: "Detects the technology stack of websites: technologies with versions and evidence, plus email provider, SPF and DNS from public DNS records. Use when an agent needs to know which CMS, e-commerce, analytics, CRM or other technologies a website uses. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/tech-stack-detector
  store-url: https://apify.com/xsi/tech-stack-detector
  pricing-checked: "2026-12-25 10:38 Europe/Brussels"
---

# Tech Stack Detector: BuiltWith & Wappalyzer Alternative

Apify Actor `xsi/tech-stack-detector` by xsi. Store page: https://apify.com/xsi/tech-stack-detector

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Detects the technology stack of websites: technologies with versions and evidence, plus email provider, SPF and DNS.

## When to use it

- An agent needs to know which technologies a website uses (CMS, e-commerce platform, analytics, CRM, live chat, payment processors, CDN).
- A list of domains must be profiled for their email provider, DNS host or verified SaaS from public DNS records.

## When not to use it

- The site is behind a login or a bot wall: bot walls are never bypassed, and such sites are free.
- The task needs data that is not visible on the public page or in public DNS records.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/tech-stack-detector` (it then appears as the tool `xsi--tech-stack-detector`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/tech-stack-detector"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/tech-stack-detector",
  "input": {
    "urls": [
      "wordpress.org",
      "allbirds.com",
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

The input schema (default build 1.0.14, read 2026-12-25) lists no required field. `urls` is the list of domains or full URLs; its prefill is `wordpress.org`, `allbirds.com`, `apify.com`. Other schema fields include `checkDns` (default true), `minConfidence` (default 50), `onlyCategories`, `includeEvidence` (default true), `includeFeatures` (default true), `maxConcurrency` (default 10) and `requestTimeoutSecs` (default 20). The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~tech-stack-detector/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~tech-stack-detector`, `pricingInfos`) on 2026-12-25 10:38 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-07. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `site-analyzed` | Website analysed | FREE $0.0012 / BRONZE $0.0011 / SILVER $0.001 / GOLD $0.0008 | One website that loaded and where at least one technology (or email/DNS provider) was found, returned as one row. Invalid or duplicate inputs, unreachable sites, bot walls (never bypassed), HTTP errors, robots.txt refusals and sites with nothing detected are free. |

On the FREE plan, 1,000 analysed websites cost $1.20. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Up to 5,000 URLs per run; duplicates and www. variants are removed for free (input schema).
- Detections below `minConfidence` (default 50) are hidden.
- Generic features (HSTS, Open Graph, RSS, cart links, HTTP/3) are listed separately and never counted as technologies.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
