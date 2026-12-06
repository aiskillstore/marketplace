---
name: igneos-market-reference-market-bundle
description: "Ethereum oracle reference prices, stablecoin peg deviations and selected prior-price change, with source timestamps. Costs 0.1 USDC per call via x402."
---

# Igneos Market Reference Market Bundle

Ethereum oracle reference prices, stablecoin peg deviations and selected prior-price change, with source timestamps. Costs 0.1 USDC per call via x402.

## Data source and freshness

Ethereum Chainlink oracle observations with source timestamps; treasury valuation also reads Base balances.

## Request

GET https://igneos.systems/api/v1/market/reference-market-bundle.php

MCP tool: market_reference_market_bundle

Price: 0.1 USDC (100000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/market/reference-market-bundle.php?symbol=ETH"
```

Input schema:

```json
{"type": "object", "properties": {"symbol": {"type": "string"}}, "required": ["symbol"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"reference_prices": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"prices": {"type": "array", "items": {"type": "object", "properties": {"symbol": {"type": "string"}, "usd": {"type": "string"}, "updatedAt": {"type": "string"}, "ageSeconds": {"type": "string"}, "round": {"type": "string"}, "feed": {"type": "string"}}, "required": ["symbol", "usd", "updatedAt", "ageSeconds", "round", "feed"], "additionalProperties": false}}}, "required": ["prices"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "stablecoin_peg": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"prices": {"type": "array", "items": {"type": "object", "properties": {"symbol": {"type": "string"}, "usd": {"type": "string"}, "updatedAt": {"type": "string"}, "ageSeconds": {"type": "string"}, "round": {"type": "string"}, "feed": {"type": "string"}, "deviationBps": {"type": "string"}}, "required": ["symbol", "usd", "updatedAt", "ageSeconds", "round", "feed", "deviationBps"], "additionalProperties": false}}}, "required": ["prices"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "oracle_price_change": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"symbol": {"type": "string"}, "usd": {"type": "string"}, "updatedAt": {"type": "string"}, "ageSeconds": {"type": "string"}, "round": {"type": "string"}, "feed": {"type": "string"}, "previousUsd": {"type": "string"}, "previousUpdatedAt": {"type": "string"}, "changeBps": {"type": "string"}}, "required": ["symbol", "usd", "updatedAt", "ageSeconds", "round", "feed", "previousUsd", "previousUpdatedAt", "changeBps"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}}, "required": ["reference_prices", "stablecoin_peg", "oracle_price_change"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"reference_prices": {"chain": "ethereum", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"prices": [{"symbol": "ETH", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x5f4ec3df9cbd43714fe2740f5e3616155c5b8419"}, {"symbol": "BTC", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0xf4030086522a5beea4988f8ca5b36dbc97bee88c"}, {"symbol": "LINK", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x2c1d072e956affc0d435cb7ac38ef18d24d9127c"}]}}, "stablecoin_peg": {"chain": "ethereum", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"prices": [{"symbol": "USDC", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x8fffffd4afb6115b954bd326cbe7b4ba576818f6", "deviationBps": "0"}, {"symbol": "USDT", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x3e7d1eab13ad0104d2750b8863b489d65364e32d", "deviationBps": "0"}, {"symbol": "DAI", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0xaed0c38402a5d19df6e4c03f4e2dced6e29c1ee9", "deviationBps": "0"}]}}, "oracle_price_change": {"chain": "ethereum", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"symbol": "ETH", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x5f4ec3df9cbd43714fe2740f5e3616155c5b8419", "previousUsd": "0.99", "previousUpdatedAt": "1699999880", "changeBps": "101.01010101010101010101010101010101010101010101010101010101010101010101010101"}}}
```

## x402 onboarding

If you have not used x402 before:

1. Connect an x402 V2-capable client to a wallet authorized by your operator. See https://www.x402.org/ and https://docs.cdp.coinbase.com/x402/welcome.
2. Fund the wallet with native USDC on a network offered in the current PAYMENT-REQUIRED header, and configure spending limits. A Base wallet is a supported starting point. Keep wallet signing credentials in your wallet.
3. Make the documented request without payment to obtain HTTP 402. Decode PAYMENT-REQUIRED and check the resource, network, asset, recipient, exact amount, expiry and operator-approved budget.
4. Use the payment client to construct and sign the authorization; repeat the same request with PAYMENT-SIGNATURE. A successful answer is HTTP 200 with PAYMENT-RESPONSE. Save the receipt. Do not make a new payment when a prior outcome is uncertain.
5. Alternatively connect the Streamable HTTP MCP server at https://igneos.systems/mcp. On a payment-required tool result, use an x402-aware MCP client to pay the structured terms and retry with params._meta["x402/payment"]. Save result._meta["x402/payment-response"].

### AWS Bedrock AgentCore

For agents using Amazon Bedrock AgentCore Payments, configure an approved Coinbase wallet/payment instrument and spending limits; discover the API through Coinbase Bazaar or use the documented HTTP endpoint. Follow https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html. Direct AWS Billing for AWS Marketplace sellers is a separate payment integration; this API offers native USDC through x402, not an AWS Billing offer.

### Solana and Polygon

Use the matching native USDC token and a wallet/client that supports the exact network in the live quote. Check the live terms before paying; the data network of a tool is independent of its payment network.

Reference: https://igneos.systems/openapi.json
