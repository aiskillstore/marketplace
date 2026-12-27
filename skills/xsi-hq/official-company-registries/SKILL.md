---
name: official-company-registries
description: "Returns official company records from France SIRENE (Annuaire des Entreprises) and GLEIF LEI: legal name, registration number, status, office and activity code. No directors, PSC or emails. Use when an agent needs to verify a French company or an LEI. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/official-company-registries
  store-url: https://apify.com/xsi/official-company-registries
  pricing-checked: "2026-12-25 10:38 Europe/Brussels"
---

# Official Company Registries: France SIRENE + GLEIF LEI

Apify Actor `xsi/official-company-registries` by xsi. Store page: https://apify.com/xsi/official-company-registries

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Returns official company records from France SIRENE and GLEIF LEI: legal name, registration number, status, office and activity code.

## When to use it

- An agent needs to verify a French company by SIREN, SIRET or French VAT number.
- An agent needs an official LEI record from GLEIF, or wants to search companies by name.

## When not to use it

- The task needs directors, persons with significant control or email addresses: they are not returned.
- The task needs UK Companies House numbers or VAT-only checks of other EU numbers: they are not offered.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/official-company-registries` (it then appears as the tool `xsi--official-company-registries`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/official-company-registries"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/official-company-registries",
  "input": {
    "queries": [
      "130025265",
      "HWUPKR0MPOU8FGXBT394",
      "name:US:Apple Inc."
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.14, read 2026-12-25) lists no required field. `queries` is the list of identifiers or name searches; its prefill is `130025265`, `HWUPKR0MPOU8FGXBT394`, `name:US:Apple Inc.`. A plain string is auto-detected as a LEI, a French SIREN (9 digits), SIRET (14 digits) or a French VAT number; prefixed strings such as `siren:`, `lei:` or `name:FR:` also work. Other schema fields include `enrichLei` (default true), `maxCompanies` (default 100), `maxResultsPerSearch` (default 5), `maxConcurrency` (default 3), `timeoutSecs` (default 20) and `includeMarkdown` (default true). The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~official-company-registries/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~official-company-registries`, `pricingInfos`) on 2026-12-25 10:38 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-11-29. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `company` | Company record returned | FREE $0.0035 / BRONZE $0.00315 / SILVER $0.0028 / GOLD $0.00245 | One company successfully retrieved from an official registry (SIRENE or GLEIF). Not found, source failures, invalid input and duplicates are free. |

On the FREE plan, 1,000 company records cost $3.50. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- `maxCompanies` (default 100) caps the company records processed and charged per run.
- `maxResultsPerSearch` (default 5) caps the companies returned for one name search; each returned company is charged once.
- Not found, source failures, invalid input and duplicates are free.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
