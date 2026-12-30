---
name: check-before-pay
description: Vet a Pathmint x402 seller and an Edge Signals ERC-20 token before paying USDC, using the check-before-pay MCP server or library (@konstantinbozukov/check-before-pay). Use before the first payment to an unfamiliar 402 URL or before swapping into a new token. pass is heuristic only—not a guarantee.
license: MIT
metadata:
  homepage: https://github.com/konstantinbozukov/edge-signals-kits/tree/main/check-before-pay
  protocol: x402
  network: eip155:8453
---

# Check before you pay

One stdio MCP server and TypeScript library that calls live [**Pathmint**](https://pathmint.edge.report?ref=agent-plugins) and [**Edge Signals**](https://signals.edge.report?ref=agent-plugins) only. The seller URL you are considering is **never** fetched with a payment-capable client.

## When to use

1. First USDC payment to an unfamiliar x402 seller URL.
2. Swap, bridge, or treasury move into a new ERC-20.
3. Stake ≥ ~$0.50 — pay-clearance compile when budget allows ($0.25 catalog).

Do not treat `pass` as permission to skip human policy.

## MCP

```bash
npx -y @konstantinbozukov/check-before-pay check-before-pay-mcp
```

| Environment | Purpose |
|---|---|
| `X402_PAYER_PRIVATE_KEY` | Optional. Enables paid checks on Base (dedicated low-balance wallet only). |
| `CHECK_BEFORE_PAY_MAX_SPEND_USDC` | Hard ceiling per tool call; cannot be raised via tool args. |

Without a payer key, tools return **`payment_required`** with setup steps only.

Tool: **`check_before_you_pay`** — inputs include `sellerUrl`, `amountUsd`, optional `token` / `chain`, `maxSpendUsdc` (default 0.10).

## Outcomes

| `outcome` | Meaning |
|---|---|
| `pass` | Heuristics OK (e.g. TRUSTED, CLEAR, SAFE) — not advice |
| `warn` | CAUTION, or ping-only live (seller answered, not fully vetted) |
| `fail` | FAIL, ABORT, AVOID, dead |
| `unknown` | Missing data, errors, skipped checks |
| `payment_required` | No payer configured |

## Live shop prices (2026-12-30)

| Shop | Route | USD |
|---|---|---|
| Pathmint | `/v1/ping` | 0.01 |
| Pathmint | `/v1/seller/vet` | 0.08 |
| Pathmint | `/v1/paths/x402-pay-clearance/compile` | 0.25 |
| Edge Signals | `/v1/token-risk` | 0.001 |
| Edge Signals | `/v1/token-verdict` | 0.01 |

Verify against [Pathmint OpenAPI](https://pathmint.edge.report/openapi.json) and [Edge Signals OpenAPI](https://signals.edge.report/openapi.json).

## Library quickstart

```bash
npm install @konstantinbozukov/check-before-pay @x402/fetch @x402/evm viem
```

Pass `createPayingFetch` so the library enforces spend caps inside the x402 payment stack.