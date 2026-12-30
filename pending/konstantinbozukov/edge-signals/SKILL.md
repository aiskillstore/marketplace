---
name: edge-signals
description: Get live crypto and on-chain data from Edge Signals (https://signals.edge.report), paid per call in USDC on Base over the x402 protocol with no API key or account. Use when an agent needs live EVM gas fees before submitting a transaction, a honeypot or token-risk check, graded token due diligence (A-F, SAFE/CAUTION/AVOID), wallet ETH/USDC balances or nonce, an ERC20 balance, a token price, a crypto news brief, Polymarket odds, or Hyperliquid funding-rate signals.
license: MIT
metadata:
  homepage: https://signals.edge.report
  protocol: x402
  network: eip155:8453
---

# Edge Signals (x402, USDC on Base)

Edge Signals is a pay-per-call HTTP API for AI agents at `https://signals.edge.report`. Each paid call costs a small amount of USDC on Base (chain id 8453), settled with the [x402](https://www.x402.org/) protocol. There are no API keys, accounts, or subscriptions.

Prices and routes below were checked against the live service on 2026-12-30. The HTTP 402 response is always the authoritative price: read it before paying.

## When to use this skill

- Before broadcasting an EVM transaction: live gas fees (`/v1/gas`).
- Before buying or approving an ERC20: honeypot / token-risk flags (`/v1/token-risk`) or a graded verdict (`/v1/token-verdict`, or `/v1/token-verdict/batch` for 2-20 tokens).
- Wallet state on Base (Ethereum when available): balances, nonce, any ERC20 balance.
- Market context: token price, crypto news brief, Polymarket odds, Hyperliquid funding extremes and Hyperliquid vs Bitget funding spreads.

## Free discovery (no payment)

| Resource | What it gives |
|---|---|
| `GET https://signals.edge.report/llms.txt` | Agent-oriented site map |
| `GET https://signals.edge.report/v1/catalog` | Machine-readable catalog with all routes and prices |
| `GET https://signals.edge.report/openapi.json` | OpenAPI 3.1 document |
| `GET https://signals.edge.report/.well-known/x402` | x402 discovery manifest |
| `GET https://signals.edge.report/.well-known/mcp.json` | MCP server discovery |
| `GET https://signals.edge.report/install.md` | Short install notes |

## Paid endpoints

All are `GET` unless noted. Amounts are USDC on Base.

| Endpoint | Required params | Optional params | Price |
|---|---|---|---|
| `/v1/gas` | none | none | $0.001 |
| `/v1/token-risk` (also accepts `POST` with JSON body `{"address","chain"}`) | `address` (ERC20 contract) | `chain`: base (default), ethereum, bsc, arbitrum, optimism, polygon | $0.001 |
| `/v1/token-verdict` | `token` (ERC20 contract) | `chain`: same list, default base | $0.01 |
| `/v1/token-verdict/batch` | `tokens` (comma-separated ERC20 contracts, 2-20) | `chain`: same list, default base | $0.16 flat per call |
| `/v1/wallet` | `address` | none | $0.001 |
| `/v1/wallet/full` | `address` | none | $0.005 |
| `/v1/erc20-balance` | `address`, `token` | `chain`: base or ethereum | $0.001 |
| `/v1/nonce` | `address` | `chain`: base or ethereum | $0.001 |
| `/v1/token` | `id` (CoinGecko id or Base ERC20 address) | none | $0.001 |
| `/v1/brief` | none | `topic`: crypto, base, defi; `limit`: 3-20 | $0.001 |
| `/v1/polymarket` | `q` | none | $0.001 |
| `/v1/signals/funding` | none | none | $0.001 |
| `/v1/signals/spreads` | none | none | $0.001 |
| `/v1/signals` | none | none | $0.002 |
| `/v1/token/history` | `id` or Base ERC20 address | `hours` (1–168, default 24) | $0.003 |
| `/v1/gas/multi` | none | `chains` (optional comma subset: base, ethereum, arbitrum, optimism) | $0.003 |
| `/v1/trade/preflight` | `token` (ERC20) | `chain`, optional `wallet` | $0.05 |

What comes back:

- `/v1/gas`: `base.maxFeePerGasGwei` and `base.maxPriorityFeePerGasGwei`; `ethereum` is filled when that chain is configured, otherwise `null`.
- `/v1/token-risk`: verdict `avoid` | `caution` | `ok`, `is_honeypot`, buy/sell tax, blacklist, owner powers. Returns HTTP 422 (not charged) when the scanner has no usable data for the token.
- `/v1/token-verdict`: letter grade A-F, band `SAFE` | `CAUTION` | `AVOID`, score 0-100, reasons. HTTP 422 when scanner data is insufficient; `degraded: true` when optional market or on-chain reads are missing.
- `/v1/token-verdict/batch`: per-token verdicts plus `result_summary`; HTTP 422 only if every token is unknown.
- `/v1/wallet`: native ETH, USDC balance, nonce. `/v1/wallet/full`: the same plus current gas fees.
- `/v1/brief`: latest headlines from CoinTelegraph and Bitcoin Magazine with source URLs and heuristic sentiment. HTTP 502 if both feeds fail.
- `/v1/signals*`: funding data with `dataAsOf`; HTTP 503 when data is stale or upstream fails.

## How to pay (x402 v2)

1. Call the endpoint without payment. It answers **HTTP 402** with a base64 `PAYMENT-REQUIRED` response header (the JSON body carries the same data).
2. Decode it. `accepts[0]` tells you what to pay: `scheme: "exact"`, `network: "eip155:8453"`, `amount` in USDC atomic units (6 decimals, so `"1000"` = $0.001), `asset` = Base USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, `payTo`, `maxTimeoutSeconds: 300`.
3. Check the amount and `payTo` against what you expect, then sign the payment with an x402 client that holds USDC on Base.
4. Retry the same request with the `PAYMENT-SIGNATURE` request header. A successful paid response is HTTP 200 with JSON.

Check first without spending anything:

```bash
curl -i "https://signals.edge.report/v1/gas"
# HTTP/2 402, payment-required: <base64 JSON>
```

Pay and retry with an x402 client. Example with the TypeScript packages (`@x402/fetch`, `@x402/evm`, `viem`):

```ts
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm";
import { privateKeyToAccount } from "viem/accounts";

// Load the key from your own secret store; never hard-code it.
const account = privateKeyToAccount(process.env.X402_PRIVATE_KEY as `0x${string}`);
const fetchWithPay = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: [{ network: "eip155:8453", client: new ExactEvmScheme(account) }],
});

const res = await fetchWithPay("https://signals.edge.report/v1/gas");
console.log(await res.json());
```

Command-line option: `npx agentcash add https://signals.edge.report` registers the shop's tools for agents that use AgentCash.

## MCP

Edge Signals also runs a remote MCP server (streamable HTTP, JSON-RPC over `POST`):

```
https://signals.edge.report/mcp?ref=agent-plugins
```

Tools: `live_gas_before_submit`, `token_risk_before_buy`, `token_verdict_before_buy`, `token_verdict_batch`, `wallet_balances`, `wallet_full_bundle`, `erc20_balance`, `wallet_nonce`, `token_price`, `token_price_history`, `crypto_brief`, `polymarket_odds`, `signals_funding_extremes`, `signals_funding_spreads`, `signals_bundle`, `gas_multi_chain`, `trade_preflight`. Free preview: `edge_signals_market_pulse`.

Calling a tool does not charge anything. It returns the matching paid HTTP URL, its price, and how to pay, for example:

```json
{"job":"live gas fees before you submit a transaction","method":"GET","pay_url":"https://signals.edge.report/v1/gas","price":"$0.001","how":"GET pay_url → HTTP 402 (authoritative price) → settle exact USDC on Base → retry with PAYMENT-SIGNATURE → maxFeePerGasGwei JSON"}
```

Then fetch `pay_url` with an x402 client as described above.

## Rules for agents

- Only pay when the user or your own spending policy allows it. Respect any spending cap.
- Pay the exact `amount` from the 402 response; do not guess prices from this file.
- Never put private keys in prompts, logs, or files shared with others.
- Rate limit: 100 requests per IP per day per path (see `x-ratelimit-*` headers).
- Treat verdicts and signals as information, not financial advice.

## Related

Pathmint (https://pathmint.edge.report) checks an x402 seller before you pay it. See the `pathmint` skill in this repository.
