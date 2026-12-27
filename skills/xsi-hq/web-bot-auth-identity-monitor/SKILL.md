---
name: web-bot-auth-identity-monitor
description: "Checks Web Bot Auth identity signals of agent domains: JWKS or signature directory, agent card, key health, robots.txt Signature-Agent coherence and rotation diff. Use when an agent or a bot-management team needs to know whether an agent domain publishes Web Bot Auth keys and an agent card, and whether keys changed since the last check. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/web-bot-auth-identity-monitor
  store-url: https://apify.com/xsi/web-bot-auth-identity-monitor
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# Web Bot Auth Monitor: JWKS, Agent Card, Key Health

Apify Actor `xsi/web-bot-auth-identity-monitor` by xsi. Store page: https://apify.com/xsi/web-bot-auth-identity-monitor

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Checks Web Bot Auth identity signals of agent domains: JWKS or signature directory, agent card, key health, robots.txt Signature-Agent coherence and rotation diff.

## When to use it

- An agent or a bot-management team needs to know whether an agent domain publishes Web Bot Auth keys and an agent card, and whether keys changed since the last check.

## When not to use it

- The task needs a reputation or trust score: this Actor reports separated evidence per proof type and no reputation score.
- The domain is private, local or not reachable over HTTPS.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/web-bot-auth-identity-monitor` (it then appears as the tool `xsi--web-bot-auth-identity-monitor`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/web-bot-auth-identity-monitor"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/web-bot-auth-identity-monitor",
  "input": {
    "domains": [
      "cloudflare.com"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.18, read 2026-12-25) lists no required field. `domains` is the list of public agent domains or HTTPS URLs (max 100); its prefill is `cloudflare.com`. Other schema fields include `domain` (single domain), `reportFormats`, `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~web-bot-auth-identity-monitor/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~web-bot-auth-identity-monitor`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-11. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.05. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `agent-domain-checked` | Agent domain checked | FREE $0.03 / BRONZE $0.027 / SILVER $0.024 / GOLD $0.0225 | One agent domain identity check with JWKS/card/coherence signals. |

On the FREE plan, 1,000 events of `agent-domain-checked` cost $30. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `domains` accepts at most 100 public agent domains or HTTPS URLs (input schema).
- Error rows are not charged (Actor README).
- HTTPS only; private IPs rejected (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
