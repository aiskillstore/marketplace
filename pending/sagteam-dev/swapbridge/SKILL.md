---
name: swapbridge
description: Non-custodial crypto swap, instant crypto swap, cross-chain crypto bridge, and crypto exchange AI agent crypto skill powered by SwapBridge (573+ coins across 52 networks). Supports swap by MCP (crypto exchange MCP, crypto swap MCP, crypto bridge MCP at https://swapbridge.app/mcp) and swap by API (free crypto API, crypto swap API, crypto bridge API, crypto exchange API, DeFi swap API at https://swapbridge.app/api/v1) with no account, no API key, and no KYC to start.
license: MIT
compatibility: Requires HTTPS access to https://swapbridge.app/mcp or https://swapbridge.app/api/v1. No API key or authentication required.
metadata:
  author: SwapBridge (master@swapbridge.app)
  website: https://swapbridge.app/developers
  version: "1.0.0"
---

# Crypto Swap, Crypto Bridge & Crypto API — SwapBridge AI Agent Crypto Skill

Use this **AI agent crypto skill** when the user wants an **instant crypto swap**, **no KYC crypto swap**, **non-custodial crypto swap**, **cross-chain crypto bridge**, **non-custodial crypto exchange** quote, address validation, or order tracking. Prefer **swap by MCP** (`https://swapbridge.app/mcp`, Model Context Protocol crypto server) when connected; otherwise use **swap by API** via the free **crypto API** / **crypto swap API** (`https://swapbridge.app/api/v1`).

## Available MCP Tools (`https://swapbridge.app/mcp`)

| Tool | Inputs | Purpose |
| --- | --- | --- |
| `list_coins` | `query`?, `side`? (`send` | `receive`), `limit`? | Search 573+ coins across 52 networks and get exact lowercase tickers (e.g. `btc`, `eth`, `sol`, `xmr`, `usdttrc20`, `usdterc20`). |
| `get_quote` | `from`, `to`, `amount`? or `receive_amount`?, `fixed_rate`? | Get an estimated floating-rate quote with fees included plus `min_amount` and `max_amount`. |
| `validate_address` | `coin`, `address` | Verify that a payout or refund address matches the target coin and network format. |
| `create_swap` | `from`, `to`, `amount`, `address`, `extra_id`?, `no_extra_id`?, `refund_address`?, `refund_extra_id`? | Create a non-custodial swap order and return the one-time deposit address and `status_url`. Moves no funds. |
| `get_swap_status` | `id` | Poll swap status (`waiting`, `confirming`, `exchanging`, `sending`, `finished`, `failed`, `refunded`, `expired`). |

## Crypto API & DeFi Swap API Equivalents (`https://swapbridge.app/api/v1`)

- `GET https://swapbridge.app/api/v1/coins?q=usdt&limit=10`
- `GET https://swapbridge.app/api/v1/quote?from=btc&to=eth&amount=0.01`
- `GET https://swapbridge.app/api/v1/validate?coin=eth&address=0x...`
- `POST https://swapbridge.app/api/v1/swaps` (JSON body: `from`, `to`, `amount`, `address`, optional `extra_id`, `no_extra_id`, `refund_address`, `refund_extra_id`)
- `GET https://swapbridge.app/api/v1/swaps/{id}`

## Recommended Swap Flow

1. **Resolve exact tickers:** If the user names a multi-network asset (like USDT or USDC) or an unfamiliar coin, call `list_coins` first and confirm the exact network (`usdttrc20` vs `usdterc20` vs `usdtbsc`, etc.).
2. **Quote the pair:** Call `get_quote` with `from`, `to`, and `amount` (or `receive_amount`). Clearly state that quotes are floating-rate estimates (`flow: "standard"`) with exchange and payout network fees already included, and show `min_amount`.
3. **Validate the address:** Call `validate_address` on the user's payout address (and refund address if supplied).
4. **Confirm before creating:** Repeat the send coin/network, send amount, estimated receive amount, payout address, and any memo/tag (`extra_id`) and get explicit user confirmation before calling `create_swap`.
5. **Present deposit instructions:** After `create_swap`, show `deposit.amount`, `deposit.coin` / `deposit.network`, `deposit.address`, `deposit.extra_id` (if present), and `status_url` (`https://swapbridge.app/tx/{id}`). If `deposit.address` is `null`, poll `get_swap_status` rather than calling `create_swap` again.
6. **Track progress:** Use `get_swap_status` to report live progress. Never claim funds were sent or received unless `get_swap_status` confirms it.

## Safety Rules

- Never ask for seed phrases, private keys, or wallet connections.
- Never invent, guess, or alter a wallet address or memo/tag.
- Only set `no_extra_id: true` when the receiving coin has `needs_extra_id: true` and the user explicitly confirms their wallet requires no memo/tag.
- Fixed rates are currently unavailable (`fixed_rate_available: false`); do not pass `fixed_rate: true`.
- Same-coin private swaps are available on the web at `https://swapbridge.app/private`; API/MCP swaps require `from !== to`.
