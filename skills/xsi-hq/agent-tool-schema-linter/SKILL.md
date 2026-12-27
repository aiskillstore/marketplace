---
name: agent-tool-schema-linter
description: "Lints agent tool schemas for strict-mode readiness, missing descriptions, sensitive parameters and token footprint, with per-provider verdicts and fixes. Use when, before shipping MCP or function-calling tools, an agent or a CI job needs to lint their schemas and get fix suggestions. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/agent-tool-schema-linter
  store-url: https://apify.com/xsi/agent-tool-schema-linter
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# Agent Tool Schema Linter: Strict, MCP, Anthropic

Apify Actor `xsi/agent-tool-schema-linter` by xsi. Store page: https://apify.com/xsi/agent-tool-schema-linter

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Lints agent tool schemas for strict-mode readiness, missing descriptions, sensitive parameters and token footprint, with per-provider verdicts and fixes.

## When to use it

- Before shipping MCP or function-calling tools, an agent or a CI job needs to lint their schemas and get fix suggestions.

## When not to use it

- The task needs to run the tools: this Actor only lints their definitions.
- Tool definitions are served from a private, local or non-HTTPS URL: private IPs are rejected.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/agent-tool-schema-linter` (it then appears as the tool `xsi--agent-tool-schema-linter`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/agent-tool-schema-linter"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/agent-tool-schema-linter",
  "input": {
    "tools": [
      {
        "name": "search_docs",
        "description": "Search public documentation by query.",
        "inputSchema": {
          "type": "object",
          "properties": {
            "query": {
              "type": "string",
              "description": "Search query"
            }
          },
          "required": [
            "query"
          ],
          "additionalProperties": false
        }
      }
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.17, read 2026-12-25) lists no required field. `tools` is the list of tool definitions to lint; the example is its prefill. Other schema fields include `urls` (public JSON URLs serving tool definitions), `reportFormats` (CI report formats per row; `[]` disables reports), `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~agent-tool-schema-linter/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~agent-tool-schema-linter`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-11. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.05. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `tool-schema-report` | Tool schema report | FREE $0.02 / BRONZE $0.018 / SILVER $0.016 / GOLD $0.015 | Lint MCP/OpenAI/Anthropic tool schemas for strict-mode readiness, missing descriptions, sensitive params and token footprint. $0.02/tool. |

On the FREE plan, 1,000 events of `tool-schema-report` cost $20. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Error rows are not charged (Actor README).
- Each row includes SARIF, JUnit and Markdown CI reports by default (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
