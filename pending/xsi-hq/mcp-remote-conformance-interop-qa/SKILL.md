---
name: mcp-remote-conformance-interop-qa
description: "Checks remote MCP servers: initialize handshake, tools, resources and prompts, OAuth discovery, client interop matrix, staging vs prod diff and hashed proof, without calling tools. Use when, before listing or releasing a remote MCP server, an agent needs a conformance report: handshake, tool schemas, OAuth discovery and client interop. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/mcp-remote-conformance-interop-qa
  store-url: https://apify.com/xsi/mcp-remote-conformance-interop-qa
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# MCP Conformance & Interop QA: Auth, Staging vs Prod

Apify Actor `xsi/mcp-remote-conformance-interop-qa` by xsi. Store page: https://apify.com/xsi/mcp-remote-conformance-interop-qa

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Checks remote MCP servers: initialize handshake, tools, resources and prompts, OAuth discovery, client interop matrix, staging vs prod diff and hashed proof, without calling tools.

## When to use it

- Before listing or releasing a remote MCP server, an agent needs a conformance report: handshake, tool schemas, OAuth discovery and client interop.

## When not to use it

- The task needs to execute a tool on the server: this Actor never calls `tools/call`.
- The endpoint is private, local or not HTTPS: private IPs are rejected.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/mcp-remote-conformance-interop-qa` (it then appears as the tool `xsi--mcp-remote-conformance-interop-qa`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/mcp-remote-conformance-interop-qa"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/mcp-remote-conformance-interop-qa",
  "input": {
    "urls": [
      "https://mcp.deepwiki.com/mcp"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.18, read 2026-12-25) lists no required field. `urls` is the list of public HTTPS remote MCP endpoints (max 50); its prefill is `https://mcp.deepwiki.com/mcp`. Other schema fields include `url` (single endpoint), `pairs` (staging vs prod endpoint pairs to diff: `[{label, stagingUrl, prodUrl}]`), `reportFormats`, `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~mcp-remote-conformance-interop-qa/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~mcp-remote-conformance-interop-qa`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-14. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `conformance-interop-report` | Conformance/interop report | FREE $0.25 / BRONZE $0.225 / SILVER $0.20 / GOLD $0.1875 | One remote MCP endpoint report with client interop matrix, auth discovery and proof hash. |
| `tool-analyzed` | Tool analyzed | FREE $0.002 / BRONZE $0.0018 / SILVER $0.0016 / GOLD $0.0015 | One MCP tool schema analyzed. |

On the FREE plan, 1,000 events of `conformance-interop-report` cost $250. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `urls` accepts at most 50 public HTTPS remote MCP endpoints (input schema).
- Charged only when the MCP `initialize` handshake succeeds; error and non-MCP rows are not charged (Actor README).
- Never calls `tools/call`; HTTPS only; private IPs rejected (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
