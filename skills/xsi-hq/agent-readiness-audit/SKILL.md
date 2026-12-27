---
name: agent-readiness-audit
description: "Audits whether AI assistants, AI search crawlers and AI shopping agents can read a website: 20 checks on AI crawler rules in robots.txt, bot walls, content without JavaScript, schema.org Product/Offer, llms.txt, sitemap, noindex/nosnippet, speed and MCP/OpenAPI discovery, with a 0-100 score and fixes. Use when asked whether a site is ready for AI agents or AI search, or to compare several sites on that."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event).
metadata:
  publisher: xsi
  actor: xsi/agent-readiness-audit
  store-url: https://apify.com/xsi/agent-readiness-audit
  pricing-checked: "2026-11-30 11:17 Europe/Brussels"
---

# AI Agent & AI Search Readiness Audit: llms.txt, Schema

Apify Actor `xsi/agent-readiness-audit` by xsi. Store page: https://apify.com/xsi/agent-readiness-audit

Audits whether AI assistants, AI search crawlers and AI shopping agents can read a website: 20 checks (AI crawler rules in robots.txt, bot walls, no-JS content, schema.org Product/Offer, llms.txt, sitemap, noindex/nosnippet, speed, MCP/OpenAPI). Score 0-100 plus fixes.

## When to use it

- Someone asks whether GPTBot or other AI crawlers can crawl a site, whether it needs llms.txt, or why AI assistants don't read it.
- Batch-auditing many websites with one comparable score and a list of fixes per site.

## When not to use it

- You want to know whether AI answers actually mention or cite a brand: that is not what this score measures (technical access, not citations), and the AI visibility tool is paused/not sold (HTTP 503) — do not send payment for it.
- You need Core Web Vitals or a JavaScript-rendered audit: this tool reads raw HTML of one page per URL.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/agent-readiness-audit` (it then appears as the tool `xsi--agent-readiness-audit`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/agent-readiness-audit"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/agent-readiness-audit",
  "input": {
    "urls": [
      "docs.apify.com",
      "llmstxt.org"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

Required input fields: `urls`. The example uses only fields from the Actor's input schema (default build, read 2026-11-30).

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~agent-readiness-audit/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~agent-readiness-audit`, `pricingInfos`) on 2026-11-30 11:17 Europe/Brussels. Pricing model `PAY_PER_EVENT`, in effect since 2026-11-26. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD, PLATINUM, DIAMOND). There is no start event. Minimum value for `maxTotalChargeUsd`: $0.01.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `domain-audited` | Website audited | FREE $0.004 / BRONZE $0.0036 / SILVER $0.003 / GOLD $0.0025 / PLATINUM $0.0025 / DIAMOND $0.0025 | One website (and the page you gave) audited with all 20 checks, a 0-100 score and fixes. Charged when the site answered with any HTTP response, including a 403 bot wall (a real finding). Invalid input, duplicates, DNS failures, connection errors, timeouts and sites answering 5xx to every client are free. |

On the FREE plan, 1,000 `domain-audited` events cost $4. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- **A checklist of technical signals, not a ranking.** A high score means agents *can* reach and parse the page; it does not prove that AI assistants or Google cite you, and it promises no traffic. Measuring actual mentions in AI answers is a different job, and that tool is paused/not sold (HTTP 503).
- **Bot walls**: we compare an identified automated agent with a browser, both from Apify's cloud (data-center) IPs, like most AI agents. We do **not** send requests pretending to be GPTBot or other AI crawlers: it would be impersonation, and CDNs that verify crawlers by IP would block the fake anyway, giving false results. So a firewall rule that blocks only one named AI crawler (while letting other automated clients in) is not visible from outside; robots.txt rules for each crawler are reported.
- **robots.txt is a request, not enforcement**; whether a crawler obeys it is up to its operator. Google-Extended and Applebot-Extended are control tokens, not separate crawlers.
- **One page per URL**, raw HTML only (up to 3 MB read), no JavaScript executed: that is precisely what non-rendering agents see. Site-level files come from the final origin after redirects.
- `speed` measures one request from Apify's servers (including DNS and TLS), not Core Web Vitals.
- llms.txt, MCP server cards, api-catalog and agent cards are young standards: we give them low weight and no AI vendor guarantees they are read.

## Facts about this tool

- Public on the Apify Store; users in the last 30 days: 0 (API, 2026-11-30). It is a new tool without reviews yet.
- Source of every fact in this file: the Actor's Store page and README, and the public Apify API. Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
