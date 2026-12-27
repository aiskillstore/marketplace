---
name: x402-payment-requirements-verifier
description: "Verifies unpaid x402 HTTP 402 responses: accepts, scheme, CAIP-2 network, asset, payTo, amount and Bazaar extension, and compares expected vs observed requirements. Use when, before agents pay an x402 endpoint, its operator or a client agent needs to verify the unpaid 402 response and compare it with the expected payment requirements. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/x402-payment-requirements-verifier
  store-url: https://apify.com/xsi/x402-payment-requirements-verifier
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# x402 Payment Verifier: 402, Bazaar, Expected vs Observed

Apify Actor `xsi/x402-payment-requirements-verifier` by xsi. Store page: https://apify.com/xsi/x402-payment-requirements-verifier

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Verifies unpaid x402 HTTP 402 responses: accepts, scheme, CAIP-2 network, asset, payTo, amount and Bazaar extension, and compares expected vs observed requirements.

## When to use it

- Before agents pay an x402 endpoint, its operator or a client agent needs to verify the unpaid 402 response and compare it with the expected payment requirements.

## When not to use it

- The task needs to pay or settle: this Actor never sends a payment.
- The endpoint is private, local or not HTTPS.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/x402-payment-requirements-verifier` (it then appears as the tool `xsi--x402-payment-requirements-verifier`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/x402-payment-requirements-verifier"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/x402-payment-requirements-verifier",
  "input": {
    "urls": [
      "https://xsi-x402.xsi-ai.workers.dev/v1/domain-rdap"
    ],
    "method": "POST"
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 0.1.21, read 2026-12-25) lists no required field. `urls` is the list of endpoint URLs expected to answer HTTP 402; its prefill is `https://xsi-x402.xsi-ai.workers.dev/v1/domain-rdap`. `method` is the HTTP method of the unpaid probe (default `GET`); its prefill is `POST`. Other schema fields include `url`, `expected` (`{scheme, network, asset, payTo, maxAmountRequired}`), `expectedByUrl`, `reportFormats`, `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~x402-payment-requirements-verifier/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~x402-payment-requirements-verifier`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-12-14. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.005. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `x402-requirements-report` | x402 requirements report | FREE $0.02 / BRONZE $0.018 / SILVER $0.016 / GOLD $0.015 | Verify unpaid x402 402 responses: accepts, scheme, network, asset, payTo, amount and consistency. No payment sent. $0.02/endpoint. |

On the FREE plan, 1,000 events of `x402-requirements-report` cost $20. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- No payment is sent (input schema and Actor README).
- Error rows are not charged (Actor README).
- HTTPS only; private IPs rejected (Actor README).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
