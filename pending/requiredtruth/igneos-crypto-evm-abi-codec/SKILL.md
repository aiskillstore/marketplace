---
name: igneos-crypto-evm-abi-codec
description: "Solidity function selector and event topic0 from a signature, plus calldata encoding and decoding for address, bool, intN/uintN, bytesN, bytes, string and T[]. Price: 0.002 USDC per call."
---

# Crypto Evm Abi Codec

Solidity function selector and event topic0 from a signature, plus calldata encoding and decoding for address, bool, intN/uintN, bytesN, bytes, string and T[].

**Price:** 0.002 USDC per successful paid call.

## When to use

Use to prepare or validate data structures and token amounts for your application.

## Request

- HTTP: `GET https://igneos.systems/api/v1/crypto/evm-abi-codec.php`
- MCP: `crypto_evm_abi_codec` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-crypto-evm-abi-codec/SKILL.md)
- [Current request and response schemas](https://igneos.systems/openapi.json)

Read the live catalog entry to obtain the exact parameter names, types, and an example request:

```sh
curl -fsS https://igneos.systems/x402.json | jq --arg url 'https://igneos.systems/api/v1/crypto/evm-abi-codec.php' '.resources[] | select(.url == $url) | {method, priceUsd, input, output, accepts}'
```

Use the example as a template, replacing its values with the inputs needed by your task. The published response schema defines the returned fields.

## Payment workflow

1. Make the request with the documented query parameters to receive the x402 V2 payment terms.
2. Verify the resource, native USDC asset, recipient, network and exact price in the live payment-required response. Use a funded, operator-authorized wallet on an offered network.
3. Use a compatible x402 client to sign and retry the same request. Save the successful response and settlement receipt; if the result is uncertain, reconcile the original payment before attempting a new one.
4. Over MCP, call the named tool, inspect the structured payment-required result, and use a compatible x402 MCP client to retry with the payment metadata.

For agent integration, see [Igneos Systems](https://igneos.systems), [x402](https://www.x402.org/) and the [AgentCore payments setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html).
