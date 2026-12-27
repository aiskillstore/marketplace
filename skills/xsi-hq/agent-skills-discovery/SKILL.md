---
name: agent-skills-discovery
description: "Discovers published Agent Skills indexes (/.well-known/agent-skills) and validates skill names, descriptions and locations. Use when an agent needs to find which Agent Skills a domain publishes and whether its skills index is valid. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/agent-skills-discovery
  store-url: https://apify.com/xsi/agent-skills-discovery
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# Agent Skills Discovery: SKILL.md Index Finder

Apify Actor `xsi/agent-skills-discovery` by xsi. Store page: https://apify.com/xsi/agent-skills-discovery

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Discovers published Agent Skills indexes (/.well-known/agent-skills) and validates skill names, descriptions and locations.

## When to use it

- An agent needs to find which Agent Skills a domain publishes and whether its skills index is valid.

## When not to use it

- The task needs a security audit of a skill's content: see the mcp-tool-change-monitor skill (skills mode).
- The index is behind a login or is not served over HTTPS.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/agent-skills-discovery` (it then appears as the tool `xsi--agent-skills-discovery`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/agent-skills-discovery"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/agent-skills-discovery",
  "input": {
    "domains": [
      "modelcontextprotocol.io"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.3, read 2026-12-25) lists no required field. Fields: `domains` (domains to check, max 20), `urls` (direct HTTPS URLs of the document to validate), and the optional wrapper fields `body` and `contentType`. The schema has no prefill; the example is the input example of the Actor README in the same default build, which states that this example was verified `found` (score 100) when the README was written. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~agent-skills-discovery/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~agent-skills-discovery`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-14. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.005. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `agent-skills-report` | Agent Skills Discovery report | FREE $0.001 / BRONZE $0.0009 / SILVER $0.0008 / GOLD $0.00075 | Discover published Agent Skills indexes (/.well-known/agent-skills) and validate skill names, descriptions and locations. $0.001/domain. |

On the FREE plan, 1,000 events of `agent-skills-report` cost $1.00. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `domains` accepts at most 20 domains (input schema).
- A generic JSON file without a skills array is `invalid_document`, not found (Actor README).
- Unreachable targets, invalid input and empty input are free (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
