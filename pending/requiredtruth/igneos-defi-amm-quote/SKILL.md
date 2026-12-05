---
name: igneos-defi-amm-quote
description: "Calculate exact-input or exact-output constant-product AMM quotes and post-swap reserves from supplied pool balances. Price: 0.002 USDC per call."
---

# Defi Amm Quote

Calculate exact-input or exact-output constant-product AMM quotes and post-swap reserves from supplied pool balances.

**Price:** 0.002 USDC per successful paid call.

## When to use

Use when planning a swap or liquidity operation; pass current reserves and exact atomic amounts from your own data.

## Request

- HTTP: `GET https://igneos.systems/api/v1/defi/amm-quote.php`
- MCP: `defi_amm_quote` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-defi-amm-quote/SKILL.md)
- [Current request and response schemas](https://igneos.systems/openapi.json)

Read the live catalog entry to obtain the exact parameter names, types, and an example request:

```sh
curl -fsS https://igneos.systems/x402.json | jq --arg url 'https://igneos.systems/api/v1/defi/amm-quote.php' '.resources[] | select(.url == $url) | {method, priceUsd, input, output, accepts}'
```

Use the example as a template, replacing its values with the inputs needed by your task. The published response schema defines the returned fields.

## Payment workflow

1. Make the request with the documented query parameters to receive the x402 V2 payment terms.
2. Verify the resource, native USDC asset, recipient, network and exact price in the live payment-required response. Use a funded, operator-authorized wallet on an offered network.
3. Use a compatible x402 client to sign and retry the same request. Save the successful response and settlement receipt; if the result is uncertain, reconcile the original payment before attempting a new one.
4. Over MCP, call the named tool, inspect the structured payment-required result, and use a compatible x402 MCP client to retry with the payment metadata.

For agent integration, see [Igneos Systems](https://igneos.systems), [x402](https://www.x402.org/) and the [AgentCore payments setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html).
