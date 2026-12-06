---
name: igneos-base-wallet-risk
description: "Base wallet risk & holdings snapshot: ETH + major token balances in USD, tx count, account age, recent DEX router use and a deterministic 0-100 counterparty risk score. Price: 0.02 USDC per call."
---

# Base Wallet Risk

Base wallet risk & holdings snapshot: ETH + major token balances in USD, tx count, account age, recent DEX router use and a deterministic 0-100 counterparty risk score.

**Price:** 0.02 USDC per successful paid call.

## When to use

Run before an execution decision or when a relevant wallet, pool or transaction changes. Inspect the returned block and observation times.

## Request

- HTTP: `GET https://igneos.systems/api/v1/base/wallet-risk.php`
- MCP: `base_wallet_risk` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-base-wallet-risk/SKILL.md)
- [Current request and response schemas](https://igneos.systems/openapi.json)

Read the live catalog entry to obtain the exact parameter names, types, and an example request:

```sh
curl -fsS https://igneos.systems/x402.json | jq --arg url 'https://igneos.systems/api/v1/base/wallet-risk.php' '.resources[] | select(.url == $url) | {method, priceUsd, input, output, accepts}'
```

Use the example as a template, replacing its values with the inputs needed by your task. The published response schema defines the returned fields.

## Payment workflow

1. Make the request with the documented query parameters to receive the x402 V2 payment terms.
2. Verify the resource, native USDC asset, recipient, network and exact price in the live payment-required response. Use a funded, operator-authorized wallet on an offered network.
3. Use a compatible x402 client to sign and retry the same request. Save the successful response and settlement receipt; if the result is uncertain, reconcile the original payment before attempting a new one.
4. Over MCP, call the named tool, inspect the structured payment-required result, and use a compatible x402 MCP client to retry with the payment metadata.

For agent integration, see [Igneos Systems](https://igneos.systems), [x402](https://www.x402.org/) and the [AgentCore payments setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html).
