---
name: c2pa-ai-disclosure-validator
description: "Detects C2PA and Content Credentials, IPTC digitalSourceType, AI disclosure, manifest links and JSON-LD on public pages, and diffs original vs published pages. Use when an agent needs to check whether a public page carries AI-content provenance or disclosure signals, or whether publication removed them. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/c2pa-ai-disclosure-validator
  store-url: https://apify.com/xsi/c2pa-ai-disclosure-validator
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# C2PA & AI Disclosure Validator: Credentials, IPTC, Diff

Apify Actor `xsi/c2pa-ai-disclosure-validator` by xsi. Store page: https://apify.com/xsi/c2pa-ai-disclosure-validator

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Detects C2PA and Content Credentials, IPTC digitalSourceType, AI disclosure, manifest links and JSON-LD on public pages, and diffs original vs published pages.

## When to use it

- An agent needs to check whether a public page carries AI-content provenance or disclosure signals, or whether publication removed them.

## When not to use it

- The task needs proof that content is human-made: absence of signals does not prove that (Actor README).
- The page is behind a login, private or not HTTPS.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/c2pa-ai-disclosure-validator` (it then appears as the tool `xsi--c2pa-ai-disclosure-validator`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/c2pa-ai-disclosure-validator"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/c2pa-ai-disclosure-validator",
  "input": {
    "urls": [
      "https://example.com"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.17, read 2026-12-25) lists no required field. `urls` is the list of public page URLs to check; its prefill is `https://example.com`. Other schema fields include `url` (single URL), `pairs` (original vs published page pairs to diff: `[{label, originalUrl, publishedUrl}]`), `reportFormats`, `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~c2pa-ai-disclosure-validator/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~c2pa-ai-disclosure-validator`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-11. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.05. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `disclosure-report` | Disclosure signal report | FREE $0.02 / BRONZE $0.018 / SILVER $0.016 / GOLD $0.015 | Detect C2PA/Content Credentials, IPTC digitalSourceType and AI disclosure signals on public pages. $0.02/URL. |

On the FREE plan, 1,000 events of `disclosure-report` cost $20. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Signal detection only: absence of signals does not prove content is human-made or non-compliant (Actor README).
- Error rows are not charged (Actor README).
- HTTPS only; private IPs rejected (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
