---
name: pathmint
description: Check an x402 seller before sending it USDC, using Pathmint (https://pathmint.edge.report), paid per call in USDC on Base over x402 with no API key. Use when an agent is about to pay an HTTP 402 endpoint and wants to know if it is live or a ghost listing, whether the listed price matches the live 402 price, whether the payTo wallet has real outside payments, a CLEAR/CAUTION/ABORT verdict before a larger payment, live x402 sellers for a job, or whether to pay Messari.
license: MIT
metadata:
  homepage: https://pathmint.edge.report
  protocol: x402
  network: eip155:8453
---

# Pathmint (x402 seller checks, USDC on Base)

Pathmint is a pay-per-call HTTP API at `https://pathmint.edge.report` that helps an agent decide whether to pay an x402 seller. Calls are paid in USDC on Base (chain id 8453) with the [x402](https://www.x402.org/) protocol. No API keys or accounts.

Prices and routes below were checked against the live service on 2026-12-30. The HTTP 402 response is always the authoritative price.

## When to use this skill

- You received an HTTP 402 from some x402 resource and want to know if it is live or dead before paying: `/v1/ping`.
- You want to compare a bazaar-listed price with the live 402 price and see payee concentration: `/v1/listing-check`.
- You want the outside USDC payment history of a seller's `payTo`: `/v1/seller-payments`.
- You are about to send $0.50 or more and want a CLEAR / CAUTION / ABORT verdict: pay-clearance compile.
- You need up to 3 live sellers for a job: live-seller compile.
- You are about to pay Messari over x402: `/v1/messari-gate`.

## Free endpoints (no payment)

| Endpoint | What it gives |
|---|---|
| `GET https://pathmint.edge.report/v1/clearance` | Weekly map: PAY / CAUTION / IGNORE on top x402 sellers by on-chain Base USDC |
| `GET https://pathmint.edge.report/v1/paths` | List of Pathmint path manifests |
| `GET https://pathmint.edge.report/v1/paths/x402-pay-clearance/quote?stake_usd=<amount>` | Compile fee vs your stake; recommends BUY_COMPILE when stake >= $0.50 |
| `GET https://pathmint.edge.report/v1/paths/x402-live-seller/quote?stake_usd=<amount>` | Same for live-seller; BUY_COMPILE when stake >= $0.70 |
| `GET https://pathmint.edge.report/v1/paths/x402-merchant-truth/quote?expected_reuses=<n>` | Same for merchant-truth |
| `GET https://pathmint.edge.report/llms.txt`, `/v1/catalog`, `/openapi.json`, `/.well-known/x402`, `/install.md` | Discovery documents |

## Paid endpoints

| Endpoint | Params | Price |
|---|---|---|
| `GET /v1/ping` | `url` (required, the x402 resource you are about to pay), `payTo` (optional) | $0.01 |
| `GET /v1/listing-check` | `url` (required) | $0.02 |
| `GET /v1/seller-payments` | `url` or `payTo` (pass at least one) | $0.02 |
| `GET /v1/seller/vet` | `url` (required) | $0.08 |
| `GET /v1/messari-gate` | `q` (required, the job), `url` (optional 402 URL) | $0.02 |
| `POST /v1/paths/x402-pay-clearance/compile` | JSON: `payTo` (or `paymentRequired`), `amountUsd` (or `stakeUsd`), optional `network`, `asset`, `lookbackDays`, `seedWallets` | $0.25 |
| `POST /v1/paths/x402-live-seller/compile` | JSON: `job` (required), `amountUsd` (or `stakeUsd`), optional `lookbackDays` (default 3, max 30) | $0.35 |
| `POST /v1/paths/x402-merchant-truth/compile` | JSON: `payTo` (required), optional `lookbackDays` (default 7, max 30), `seedWallets` | $0.55 |

What comes back:

- `/v1/ping`: live or dead (ghost listing) for the resource URL.
- `/v1/listing-check`: `PAY` | `MISMATCH` | `SINGLE` | `UNLISTED` | `DEAD`.
- `/v1/seller-payments`: outside USDC paid to that `payTo`, the last outside payment, self-traffic removed, and live price vs listing when `url` is set.
- `/v1/messari-gate`: `SKIP_MESSARI` | `PAY_MESSARI` | `ABORT`. This is a gate, not Messari data.
- Pay-clearance compile: `CLEAR` | `CAUTION` | `ABORT` for that `payTo`. Skip it for $0.001 dust payments.

## Suggested flow before paying an x402 seller

1. `GET /v1/ping?url=<resource>` ($0.01). If dead, do not pay.
2. If useful, `GET /v1/listing-check?url=<resource>` ($0.02) and `GET /v1/seller-payments?url=<resource>` ($0.02).
3. If the stake is $0.50 or more, check the free quote, then `POST /v1/paths/x402-pay-clearance/compile`. On `ABORT`, do not pay that seller.

## How to pay (x402 v2)

1. Call the endpoint without payment. It answers **HTTP 402** with a base64 `PAYMENT-REQUIRED` response header (the JSON body carries the same data).
2. Decode it. `accepts[0]` gives `scheme: "exact"`, `network: "eip155:8453"`, `amount` in USDC atomic units (6 decimals, so `"10000"` = $0.01), `asset` = Base USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, `payTo`, `maxTimeoutSeconds`.
3. Check the amount and `payTo`, then sign with an x402 client that holds USDC on Base.
4. Retry the same request with the `PAYMENT-SIGNATURE` request header.

Check first without spending anything:

```bash
curl -i "https://pathmint.edge.report/v1/ping?url=https%3A%2F%2Fsignals.edge.report%2Fv1%2Fgas"
# HTTP/2 402, payment-required: <base64 JSON>
```

Example with the TypeScript packages (`@x402/fetch`, `@x402/evm`, `viem`):

```ts
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

// Load the key from your own secret store; never hard-code it.
const account = privateKeyToAccount(process.env.X402_PRIVATE_KEY as `0x${string}`);
const fetchWithPay = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: [{ network: "eip155:8453", client: new ExactEvmScheme(account) }],
});

const url = "https://pathmint.edge.report/v1/ping?url=" +
  encodeURIComponent("https://signals.edge.report/v1/gas");
const res = await fetchWithPay(url);
console.log(await res.json());
```

Command-line option: `npx agentcash add https://pathmint.edge.report`.

## MCP

Pathmint runs a remote MCP server (streamable HTTP, JSON-RPC over `POST`):

```
https://pathmint.edge.report/mcp?ref=agent-plugins
```

Tools: `ping_x402_before_pay`, `listing_check_before_pay`, `seller_payments`, `pathmint_seller_vet`, `x402_pay_clearance`, `x402_live_seller_compile`, `x402_merchant_truth_compile`, `messari_gate_before_pay`, `token_risk_before_buy`, `token_verdict_graded` (token tools proxied from Edge Signals). Free preview: `pathmint_probe_basic`.

Calling a tool does not charge anything. It returns the matching paid HTTP URL, its price, and how to pay, for example:

```json
{"job":"ping this x402 URL before you send USDC","method":"GET","pay_url":"https://pathmint.edge.report/v1/ping?url=https%3A%2F%2Fsignals.edge.report%2Fv1%2Fgas","price":"$0.01","path_id":"x402-ping"}
```

Then fetch `pay_url` with an x402 client as described above.

## Rules for agents

- Only pay when the user or your own spending policy allows it. Respect any spending cap.
- Pay the exact `amount` from the 402 response; do not guess prices from this file.
- Never put private keys in prompts, logs, or files shared with others.
- Treat Pathmint verdicts as information to support a decision, not a guarantee.

## Related

Edge Signals (https://signals.edge.report) sells live gas, token-risk, wallet, and market data. See the `edge-signals` skill in this repository.
