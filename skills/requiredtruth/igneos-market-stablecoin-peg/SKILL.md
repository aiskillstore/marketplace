---
name: igneos-market-stablecoin-peg
description: "USDC, USDT and DAI USD oracle prices and deviation from one dollar, with source age. Price: 0.005 USDC per call."
---

# Market Stablecoin Peg

USDC, USDT and DAI USD oracle prices and deviation from one dollar, with source age.

**Price:** 0.005 USDC per successful paid call.

## When to use

Use for scheduled market monitoring or treasury valuation. Inspect observation ages before using a price.

## Request

- HTTP: `GET https://igneos.systems/api/v1/market/stablecoin-peg.php`
- MCP: `market_stablecoin_peg` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-market-stablecoin-peg/SKILL.md)
- [Current request and response schemas](https://igneos.systems/openapi.json)

Read the live catalog entry to obtain the exact parameter names, types, and an example request:

```sh
curl -fsS https://igneos.systems/x402.json | jq --arg url 'https://igneos.systems/api/v1/market/stablecoin-peg.php' '.resources[] | select(.url == $url) | {method, priceUsd, input, output, accepts}'
```

Use the example as a template, replacing its values with the inputs needed by your task. The published response schema defines the returned fields.

## Payment workflow

1. Make the request with the documented query parameters to receive the x402 V2 payment terms.
2. Verify the resource, native USDC asset, recipient, network and exact price in the live payment-required response. Use a funded, operator-authorized wallet on an offered network.
3. Use a compatible x402 client to sign and retry the same request. Save the successful response and settlement receipt; if the result is uncertain, reconcile the original payment before attempting a new one.
4. Over MCP, call the named tool, inspect the structured payment-required result, and use a compatible x402 MCP client to retry with the payment metadata.

For agent integration, see [Igneos Systems](https://igneos.systems), [x402](https://www.x402.org/) and the [AgentCore payments setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html).
