---
name: openapi-spec-finder-diff
description: "Finds the OpenAPI or Swagger spec of an API domain and diffs it against the previous run, or compares two specs and lists breaking vs non-breaking changes; optional agent tool definitions. Use when an agent that calls third-party APIs needs to find an API's OpenAPI spec or detect breaking changes between two versions of a spec. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/openapi-spec-finder-diff
  store-url: https://apify.com/xsi/openapi-spec-finder-diff
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# OpenAPI Spec Finder & Breaking-Change Diff + Agent Tools

Apify Actor `xsi/openapi-spec-finder-diff` by xsi. Store page: https://apify.com/xsi/openapi-spec-finder-diff

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Finds the OpenAPI or Swagger spec of an API domain and diffs it against the previous run, or compares two specs and lists breaking vs non-breaking changes; optional agent tool definitions.

## When to use it

- An agent that calls third-party APIs needs to find an API's OpenAPI spec or detect breaking changes between two versions of a spec.

## When not to use it

- The spec is not public, is disallowed by robots.txt or is behind a login: such targets are free and return no spec.
- The task needs to call the API itself.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/openapi-spec-finder-diff` (it then appears as the tool `xsi--openapi-spec-finder-diff`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/openapi-spec-finder-diff"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/openapi-spec-finder-diff",
  "input": {
    "mode": "find",
    "targets": [
      "petstore3.swagger.io",
      "https://petstore.swagger.io/v2/swagger.json"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.1.7, read 2026-12-25) lists no required field. `mode` prefill is `find`; `targets` prefill is `petstore3.swagger.io`, `https://petstore.swagger.io/v2/swagger.json`. Other schema fields include `baseSpec` and `headSpec` (compare mode), `comparisons`, `strict` (default true), `maxChanges` (default 500), `diff` (default true), `toolFormat` (default `none`), `maxTools` (default 200), `onlyChanges`, `onlyBreaking`, `stateStore`, `maxTargets` (default 100), `timeoutSecs` (default 15), `maxSpecMb` (default 8), `includeMarkdown` (default true), `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~openapi-spec-finder-diff/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~openapi-spec-finder-diff`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-11-28. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `spec` | OpenAPI spec found and processed | FREE $0.003 / BRONZE $0.0027 / SILVER $0.0024 / GOLD $0.002 | One OpenAPI/Swagger spec found, parsed and compared with the previous snapshot (baseline or comparison), with tool definitions if requested. Targets without a spec, unreachable hosts, robots.txt-disallowed targets, oversized specs and invalid input are free. |
| `comparison` | OpenAPI comparison delivered | FREE $0.003 / BRONZE $0.0027 / SILVER $0.0024 / GOLD $0.002 | One successful comparison of two OpenAPI/Swagger specs (base vs head, URL or inline) with the list of breaking and non-breaking changes. Unreachable, robots.txt-disallowed, unparsable or oversized specs and invalid input are free. |

On the FREE plan, 1,000 events of `spec` cost $3.00. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Targets without a spec, unreachable hosts, robots.txt-disallowed targets, oversized specs and invalid input are free (pricing).
- `maxTargets` (default 100) caps targets per run; `maxComparisons` (default 20) caps comparisons per run (input schema).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
