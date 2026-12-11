---
name: crypto-swap-no-kyc-mcp
description: Swap crypto with no KYC and no account, between any of 647 coins and tokens on 69 networks, through Zcash Swap (https://zcashswap.app). Use it when someone wants to swap, exchange, convert or bridge crypto across coins or chains, such as BTC to ETH, USDT on Tron to SOL, ETH to XMR, USDC on Base to USDT on Ethereum, or any coin to and from Zcash (ZEC). Covers finding the right coin and network, minimums, quotes, creating the swap, handing over the deposit details and following the swap until the payout lands.
---

# Crypto Swap No KYC: MCP Server and Agent Skill

Zcash Swap (https://zcashswap.app) swaps 647 coins and tokens across 69 networks, with no sign-up, no email and no KYC. Any pair works: BTC to ETH, USDT on Tron to SOL, ETH to XMR, the same token from one chain to another, and every coin to and from Zcash (ZEC), where the site began. Each swap gets a one-time deposit address, and once the coins arrive there, the other coin is paid to the person's own address, usually within minutes.

You can run a swap from start to end yourself, through the MCP server or with plain HTTPS calls.

## Connect

- **MCP server**, Streamable HTTP, nothing to install: `https://zcashswap.app/mcp`
  Any MCP client that takes a remote server can use it: ChatGPT, Claude, Cursor, VS Code, Windsurf, Codex, Gemini CLI and others. Setup steps for each are at https://github.com/zcashswap/crypto-swap-no-kyc-mcp
  Tools: `find_coins`, `get_limits`, `get_quote`, `check_address`, `create_swap`, `get_swap_status`.
- **HTTP API**, JSON over HTTPS, described at the end of this file. Any agent that can make web requests can run a swap with it, MCP or not.

## Rules

1. Never ask for, accept or store a seed phrase or a private key.
2. Before creating a swap, read back the coin and network on both sides, the amount and the payout address (with its memo or tag, if any), and wait for a clear yes.
3. Creating a swap moves no funds. Before any funds move, show the deposit address, the exact amount, the coin with its network and the deposit memo when there is one. Send or sign only after the person confirms those exact details, and send the whole amount in one transfer.
4. The payout address must belong to the person and sit on the network of the coin they receive. Check it with `check_address` first.
5. The rate floats. Present the quote as an estimate: the payout follows the rate at the moment the deposit is confirmed.
6. Give the person the status link from the swap, so they can follow it and reach support without you.

## A swap, step by step

1. **Find the codes.** `find_coins` with words like `bitcoin`, `usdt tron` or `eth base`. A token on several networks has one code per network: `USDT-TRX` is USDT on Tron, `USDT-ETH` is USDT on Ethereum. `ZEC` is Zcash. Use the network the person's coins are actually on; sending on another network loses them.
2. **Read the minimum.** `get_limits` for the pair. The amount sent must be at least `min`, and it moves with the market.
3. **Quote.** `get_quote` with the amount of the coin sent. It returns `receive` and `rate`.
4. **Check the payout address.** `check_address` with the receiving code. For ZEC, use a transparent address that starts with `t1`. If `needs_memo` is true for the receiving coin, ask whether the receiving wallet needs a memo or destination tag.
5. **Create the swap.** `create_swap` with `from`, `to`, `amount`, `address`, and `memo` or `refund` when needed. The refund address is optional and sits on the network of the coin sent. The answer holds `id`, `status_url`, `deposit_address`, `deposit_memo` and `send_amount`.
6. **Send the deposit.** Exactly `send_amount` of the coin sent, on its network, to `deposit_address`, in one transfer, with `deposit_memo` when it is not empty. A withdrawal from an exchange works too: choose the same network and withdraw a little more than the minimum, since the amount that reaches the address is what counts.
7. **Follow it.** `get_swap_status` with the id. Stages run `deposit`, `confirming`, `sending`, `done`. `failed`, `refunded` and `expired` are the other endings. Never send to the deposit address of an expired swap; create a new one.

If you cannot send funds yourself, hand over a link with the swap filled in, and the person finishes on the site: `https://zcashswap.app/?from=USDT-TRX&to=ZEC&amount=100`

## Good to know

- Any two coins in the catalog can be swapped, including one token moving between chains, such as USDT on Ethereum to USDT on Tron. Pick the code for the exact network on each side.
- Most swaps finish within minutes. The deposit has to confirm on its own chain first, so slow chains take longer: Bitcoin needs about one block, Monero 20 to 40 minutes.
- ZEC payouts go to a transparent Zcash address that starts with `t1`, on the Zcash chain itself; the person can shield the ZEC in their own wallet afterwards. ZEC can be sent from any Zcash wallet, such as Zashi, Ywallet or Zingo, or from an exchange.
- Guides for the most used coins, in both directions: https://zcashswap.app/llms.txt

## HTTP API

All answers are JSON with `"ok": true` or `"ok": false` and an `error` code.

| Step | Request | Answer |
|---|---|---|
| Find a coin | `GET https://zcashswap.app/api/assets?q=usdt%20tron` | `{"ok":true,"assets":[{"code":"USDT-TRX","symbol":"USDT","network":"Tron","hint":"T…","memo":false,"sell":true,"buy":true,...}]}`. `sell`: can be sent. `buy`: can be received. |
| Minimum | `GET https://zcashswap.app/api/limits?from=USDT-TRX&to=ZEC` | `{"ok":true,"min":"26.2671","max":""}` |
| Quote | `GET https://zcashswap.app/api/quote?from=USDT-TRX&to=ZEC&amount=100` | `{"ok":true,"receive":"0.112714","rate":"0.00112714"}` |
| Check an address | `GET https://zcashswap.app/api/address?asset=ZEC&address=t1...` | `{"ok":true,"valid":true}` (`null` when it could not be checked) |
| Create the swap | `POST https://zcashswap.app/api/swap` with `Content-Type: application/json` and `{"from":"USDT-TRX","to":"ZEC","amount":"100","address":"t1...","refund":"T..."}` | `{"ok":true,"id":"3f9a0c1d2b4e5f60"}` |
| Deposit details and status | `GET https://zcashswap.app/api/status?id=3f9a0c1d2b4e5f60` | `{"ok":true,"swap":{"stage":"deposit","deposit":"...","memo":"","send":"100","receive":"≈ 0.1127",...}}` |

The status page for people is `https://zcashswap.app/swap/<id>`.

Error codes: `pair` (unknown code, or the same coin on both sides), `amount`, `address` (payout address does not fit the network), `memo`, `refund`, `min` and `max` (with the limit in the answer), `unknown` (no such swap), `busy` (too many requests; wait and retry), `unavailable` (try again in a minute).

Limits per IP address: 8 new swaps per 10 minutes, 90 quotes per minute.
