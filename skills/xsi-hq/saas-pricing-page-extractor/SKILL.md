---
name: saas-pricing-page-extractor
description: "Extracts public SaaS pricing pages to stable JSON: plans, prices, currency, billing period, limits, free tier, trial and enterprise or contact-sales plans. Use when an agent needs the plans and prices of a SaaS product. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/saas-pricing-page-extractor
  store-url: https://apify.com/xsi/saas-pricing-page-extractor
  pricing-checked: "2026-12-25 10:38 Europe/Brussels"
---

# SaaS Pricing Page Extractor: Plans, Prices & Limits to JSON

Apify Actor `xsi/saas-pricing-page-extractor` by xsi. Store page: https://apify.com/xsi/saas-pricing-page-extractor

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Extracts public SaaS pricing pages to stable JSON: plans, prices, currency, billing period, limits, free tier, trial and enterprise or contact-sales plans.

## When to use it

- An agent needs the plans, prices, currency, billing period or limits of a SaaS product.
- Several pricing pages must be compared as normalized JSON or as a compact Markdown table.

## When not to use it

- The page is not public, or robots.txt disallows it: it is not fetched and is free.
- The layout gives no plan with medium or high confidence: the page is free.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/saas-pricing-page-extractor` (it then appears as the tool `xsi--saas-pricing-page-extractor`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/saas-pricing-page-extractor"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/saas-pricing-page-extractor",
  "input": {
    "urls": [
      "https://supabase.com/pricing",
      "https://vercel.com/pricing",
      "https://www.getharvest.com/pricing"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.17, read 2026-12-25) lists no required field. `urls` is the list of pricing page URLs or domains; its prefill is `https://supabase.com/pricing`, `https://vercel.com/pricing`, `https://www.getharvest.com/pricing`. Other schema fields include `discover` (default true), `acceptLanguage` (default `en`), `maxPages` (default 500), `maxConcurrency` (default 4), `timeoutSecs` (default 20) and `includeMarkdown` (default true). The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~saas-pricing-page-extractor/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~saas-pricing-page-extractor`, `pricingInfos`) on 2026-12-25 10:38 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-11-28. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `pricing-page` | Pricing page extracted | FREE $0.005 / BRONZE $0.0045 / SILVER $0.004 / GOLD $0.0035 | One pricing page (input URL) from which at least one plan was extracted with medium or high confidence, returned as normalized JSON. Unreachable pages, HTTP errors, robots.txt-disallowed pages, pages without plans and low-confidence layouts are free. |

On the FREE plan, 1,000 extracted pricing pages cost $5. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `maxPages` (default 500, 1 to 5,000) caps the input URLs processed in one run, and the run is also capped by the Maximum cost per run.
- For a domain or homepage, the Actor looks for /pricing, /plans and a Pricing link on the homepage; only one result per input URL is charged.
- Currency and wording can depend on the site's own geo or language logic.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
