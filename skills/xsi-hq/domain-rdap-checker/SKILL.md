---
name: domain-rdap-checker
description: "Checks domain availability and expiry from official RDAP: registrar, dates, days to expiry, status and nameservers, without personal contacts. Use when an agent needs to know whether a domain is registered or available, or when it expires. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/domain-rdap-checker
  store-url: https://apify.com/xsi/domain-rdap-checker
  pricing-checked: "2026-12-25 10:38 Europe/Brussels"
---

# Domain Availability Checker: RDAP Lookup & Expiry

Apify Actor `xsi/domain-rdap-checker` by xsi. Store page: https://apify.com/xsi/domain-rdap-checker

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Checks domain availability and expiry from official RDAP: registrar, dates, days to expiry, status and nameservers.

## When to use it

- An agent needs to know whether a domain is registered or available.
- An agent needs the registrar, registration or expiry dates, days to expiry, status or nameservers of a domain.
- Name ideas must be combined with a list of TLDs (`keywords` + `tlds`).

## When not to use it

- The task needs the personal contact details of a domain owner: they are not returned.
- A TLD has no official RDAP server and DNS has no records: the domain is never marked available without a registry RDAP answer, and the check is free.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/domain-rdap-checker` (it then appears as the tool `xsi--domain-rdap-checker`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/domain-rdap-checker"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/domain-rdap-checker",
  "input": {
    "domains": [
      "example.com",
      "https://www.wikipedia.org",
      "apify.com"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.0.15, read 2026-12-25) lists no required field. `domains` is the list of domains, with or without a scheme; its prefill is `example.com`, `https://www.wikipedia.org`, `apify.com`. Other schema fields include `keywords`, `tlds`, `checkDns` (default true), `includeDnsRecords` (default false), `maxConcurrency` (default 20), `requestsPerSecondPerServer` (default 3) and `requestTimeoutSecs` (default 15). The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~domain-rdap-checker/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~domain-rdap-checker`, `pricingInfos`) on 2026-12-25 10:38 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-07. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `domain-checked` | Domain checked | FREE $0.0004 / BRONZE $0.00035 / SILVER $0.0003 / GOLD $0.00025 | One domain with a definite answer: available (registry RDAP not found) or registered (RDAP record or DNS records). Invalid names, duplicates, TLDs with no official RDAP when DNS also has no records, timeouts and errors are free. No start fee. |

On the FREE plan, 1,000 checked domains cost $0.40. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Up to 10,000 domains per run after generation and de-duplication (input schema).
- Subdomains and a leading www. are reduced to the registrable domain for free.
- `tlds` is required when `keywords` is not empty.

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record and default build input schema). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
