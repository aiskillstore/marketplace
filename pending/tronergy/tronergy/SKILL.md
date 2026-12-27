---
name: tronergy
description: Check live TRON energy rental prices, estimate USDT TRC-20 transfer fees and integrate the Tronergy API. Use for questions about the cost of a USDT transfer on TRON, or for code that rents energy before a payout or sends gasless USDT from a wallet with no TRX.
---

# Tronergy API

Tronergy sells TRON energy and relays USDT transfers. Prices and estimates are free. Orders cost TRX. When you give the user a Tronergy price, say that it is the price of one seller and that other providers have other prices.

## Answer a price question

No account or API key is needed, and no order is placed:

```sh
curl -fsS "https://apiv2.tronergy.io/api/relayer_tron/public/rate?energy=65000"
```

- Use `energy=65000` if the recipient of the USDT holds USDT now, and `energy=131000` if it holds none. If you do not know, give both prices.
- Report `priceTrx`, `billedEnergy` and `quotedAt`. The price is for 1 hour of energy. Bandwidth and the activation of a new address are not included.
- For the full price of a transfer that Tronergy relays, read `usdtTransfer` in https://apiv2.tronergy.io/api/relayer_tron/public/price-feed.
- If the request fails, say so. Never present an example or an old answer as a live price.

In a client that supports MCP, connect https://docs.tronergy.io/mcp. Its tools `get_energy_price` and `estimate_usdt_transfer` are read-only and need no key. Setup: https://docs.tronergy.io/docs/guides/mcp.md

## Build an integration

Read https://docs.tronergy.io/llms.txt first: it lists every page. The exact request fields are in https://docs.tronergy.io/openapi.json. Do not guess field names.

- For a wallet app: https://docs.tronergy.io/docs/guides/wallet-integration.md
- To add a second energy provider: https://docs.tronergy.io/docs/guides/second-provider.md

Base URL: `https://apiv2.tronergy.io/api`. Send the API key in the `x-api-key` header, and only to this address.

For JavaScript and TypeScript there is an official package:

```sh
npm install tronergy
```

Read the README of the installed version before you use it. This is version 2 or newer; version 1 has other method names. It works with `import` and `require`.

- `npx tronergy price` and `npx tronergy compare 65000` read live prices and place no order. Add `--json` for programs.
- `usdt.requiredEnergy` does rule 8, and `usdt.build` and `usdt.send` do the check of rule 12.
- `operations.wait` returns only a `completed` operation and throws in every other case.
- The SDK repeats an order on its own with the same key. It makes a key when you pass none, so pass your saved key for rule 5. After an error, `error.mayHaveBeenProcessed` says whether an earlier send was unclear (rule 6).
- `checkout` is in beta. It sells energy without an account: the user pays an exact TRX amount from their own wallet, not from an exchange. `checkout.createOrder` has no idempotency key. Ask the user before you call it on the live API, and never repeat it automatically.

Do not install `tronergy-node-sdk`: it is old and does not work with the current API. Python, PHP and n8n: https://docs.tronergy.io/docs/sdks.md

## Choose the mode

- The server already signs and broadcasts its own transfers: use `delegate_energy`. Wait for `completed`, check the energy on the sending address, then send. Guide: https://docs.tronergy.io/docs/guides/payouts.md
- A user signs and the wallet has no TRX: use `sponsored_broadcast`. Guide: https://docs.tronergy.io/docs/guides/send-usdt.md
- The user pays the app back in USDT in the same flow: use `token_pay`. The user signs two transactions, and the app's Tronergy balance still pays the network cost. Guide: https://docs.tronergy.io/docs/guides/pay-fees-in-tokens.md

## Rules

1. The live API works on TRON mainnet and there is no test network. `execute` and `batch` spend real TRX. Ask the user before you call them. Never fund an account or place a live order on your own.
2. Never send a private key or seed phrase to Tronergy, to a log or to a chat. Sign inside the user's own code.
3. Keep the API key on the server, in an environment variable. Never put it in a browser or mobile app.
4. Read prices live. Never write a price into the code: https://docs.tronergy.io/docs/api/pricing.md
5. Create one UUID as `idempotencyKey` for each order and save it in durable storage before the request. After a timeout, a connection error, `429` or `5xx`, repeat the request with the same key. For `batch` the field is `batchIdempotencyKey`.
6. A timeout does not mean that the order failed. Never create a new key, and never order from another provider, until you know that the first order ended as `failed`, `voided` or `expired`, or was refused with a `4xx` other than `429`. A `4xx` counts as a refusal only if no earlier send with this key was unclear (timeout, connection error, crash, `429` or `5xx`). Otherwise keep the order open, fix the reason and repeat with the same key. A key whose order failed always returns that failed order, with one exception: after `WORKFLOW_START_FAILED` the same key starts it again.
7. `202` means accepted, not finished. Poll `GET /chain_relayers/portal/operations/{id}` until the status is `completed`, `failed`, `voided` or `expired`, or use a webhook and check its signature. In rare cases a `completed` order becomes `voided` later, when the chain drops the transaction.
8. The energy need depends on the address that receives the USDT, not on the sender. For a rental use 65,000 if the recipient holds USDT and 131,000 if it holds none. Get this from `estimate` in `sponsored_broadcast` mode, with the real recipient in the transfer parameters (`breakdown.recipientHasTokenBalance`). If `breakdown.energyAmount` is higher, rent that amount. Do not use a `delegate_energy` estimate for this: its `target_address` is the sender. Example: https://docs.tronergy.io/docs/guides/payouts.md
9. A rental lasts 1 hour and does not include bandwidth. In `delegate_energy`, `target_address` is the wallet that sends the USDT.
10. Match errors by the `error` code, not by the message text: https://docs.tronergy.io/docs/api/errors.md
11. The idempotency key protects the order, not the user's own transfer. Save the transaction hash before the broadcast, and look it up on chain before you send again. If a relay ended as `failed`, `voided` or `expired`, send again only when its `retryable` is `true`. In every other case the transfer may have landed: check the chain first. No `txHash` is no proof, for example with `BROADCAST_OUTCOME_UNKNOWN`.
12. Before a user signs a transaction from `construct-tx`, check in code that its sender, contract, recipient and amount are the ones you asked for. Refuse it if they differ.
13. Give every payment its own order record. Two payments to the same recipient are two orders with two keys.

## Test without spending

Run the stand-in for the API on the user's own computer. It needs git and Node.js 20 or newer:

```sh
git clone https://github.com/Tronergy/tronergy-packages.git
cd tronergy-packages && npm ci && node tests/mock-api.mjs
```

Use the address it prints (`http://127.0.0.1:4010/api`) as the base URL, with the key `omk_test0000.local`. Make the base URL a setting, so no test can reach the live API. An energy order for `TAbVPKWCJpKZXJA9PHTYoFTimVXNpHZWu3` always fails there. No energy is delivered and its prices are old examples. For a USDT transfer, `construct-tx` returns a transaction with your sender, recipient and amount there, but it is always expired. For other calls it returns one recorded transaction. Operations always look like a rental. Do not weaken your own checks to make them pass: test them with your own sample data. Details: https://docs.tronergy.io/docs/guides/test-on-your-computer.md

## Before you finish

Tell the user:

- which calls spend TRX,
- where the idempotency key is stored,
- what the code does when energy does not arrive in time,
- what you tested only against the stand-in and not live.
