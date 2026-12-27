---
name: federal-register-ecfr-for-agents
description: "Returns official US Federal Register documents and in-force eCFR sections as JSON and Markdown, from the official no-key APIs. Use when an agent needs official US federal rules, proposed rules, notices or the text of a Code of Federal Regulations section. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/federal-register-ecfr-for-agents
  store-url: https://apify.com/xsi/federal-register-ecfr-for-agents
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# Federal Register and eCFR for AI Agents

Apify Actor `xsi/federal-register-ecfr-for-agents` by xsi. Store page: https://apify.com/xsi/federal-register-ecfr-for-agents

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Returns official US Federal Register documents and in-force eCFR sections as JSON and Markdown, from the official no-key APIs.

## When to use it

- An agent needs official US federal rules, proposed rules, notices or the text of a Code of Federal Regulations section.

## When not to use it

- The task needs regulations.gov comments: they are not included (Actor README).
- The task needs legal advice or non-US law: US federal material only, not legal advice.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/federal-register-ecfr-for-agents` (it then appears as the tool `xsi--federal-register-ecfr-for-agents`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/federal-register-ecfr-for-agents"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/federal-register-ecfr-for-agents",
  "input": {
    "action": "search_federal_register",
    "query": "truth in lending",
    "documentTypes": [
      "RULE"
    ],
    "publicationDateGte": "2026-01-01",
    "includeFullText": false,
    "includeMarkdown": true,
    "maxRecords": 3
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.2.9, read 2026-12-25) lists no required field. Prefills: `action` `search_federal_register`, `query` `truth in lending`, `documentTypes` `["RULE"]`, `publicationDateGte` `2026-01-01`, `includeFullText` false, `includeMarkdown` true, `maxRecords` 3. Other schema fields include `sortOrder`, `agencies`, `publicationDateLte`, `cfrTitle`, `cfrPart`, `documentNumbers`, `ecfrTitle`, `ecfrPart`, `ecfrSection`, `ecfrDate`, `body` and `contentType`. `action` accepts `search_federal_register`, `get_federal_register_documents`, `public_inspection`, `ecfr_titles`, `ecfr_structure`, `ecfr_text` and `ecfr_search`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~federal-register-ecfr-for-agents/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~federal-register-ecfr-for-agents`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-11-29. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `record-returned` | Record returned | FREE $0.0014 / BRONZE $0.00126 / SILVER $0.00112 / GOLD $0.00098 | One official record successfully returned: a Federal Register or public-inspection document, an eCFR part or section text, an eCFR search hit, the eCFR titles catalog, or one title's structure. Empty official results, not-found rows, invalid inputs and failed requests are free. |

On the FREE plan, 1,000 events of `record-returned` cost $1.40. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `maxRecords` default 10, maximum 100 (input schema).
- Empty official results, not-found rows, invalid inputs and failed requests are free (pricing).
- Not affiliated with NARA, the Office of the Federal Register or GPO; not legal advice (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
