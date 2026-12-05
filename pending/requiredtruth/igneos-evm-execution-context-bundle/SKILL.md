---
name: igneos-evm-execution-context-bundle
description: "Base pool depth and fee-adjusted quote, finalized network state and Ethereum oracle reference prices. Costs 0.1 USDC per call via x402."
---

# Igneos Evm Execution Context Bundle

Base pool depth and fee-adjusted quote, finalized network state and Ethereum oracle reference prices. Costs 0.1 USDC per call via x402.

## Data source and freshness

Base chain observations for state reads, or calculations from the supplied inputs for fee budgets. See returned block and timestamp fields where supplied.

## Request

GET https://igneos.systems/api/v1/evm/execution-context-bundle.php

MCP tool: evm_execution_context_bundle

Price: 0.1 USDC (100000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/evm/execution-context-bundle.php?tokenA=0x4200000000000000000000000000000000000006&tokenB=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&amountInRaw=1000000000000000"
```

Input schema:

```json
{"type": "object", "properties": {"tokenA": {"type": "string"}, "tokenB": {"type": "string"}, "amountInRaw": {"type": "string"}}, "required": ["tokenA", "tokenB", "amountInRaw"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"pool_price_depth": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"pool": {"type": "string"}, "tokenIn": {"type": "string"}, "tokenOut": {"type": "string"}, "reserveInRaw": {"type": "string"}, "reserveOutRaw": {"type": "string"}, "amountInRaw": {"type": "string"}, "amountOutRaw": {"type": "string"}, "spotPriceOutPerIn": {"type": "string"}, "impactIncludingFeeBps": {"type": "string"}}, "required": ["pool", "tokenIn", "tokenOut", "reserveInRaw", "reserveOutRaw", "amountInRaw", "amountOutRaw", "spotPriceOutPerIn", "impactIncludingFeeBps"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "network_status": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"gasUsed": {"type": "string"}, "gasLimit": {"type": "string"}, "baseFeeWei": {"type": "string"}, "transactions": {"type": "string"}, "chainId": {"type": "string"}, "headAgeSeconds": {"type": "string"}}, "required": ["gasUsed", "gasLimit", "baseFeeWei", "transactions", "chainId", "headAgeSeconds"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "reference_prices": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"prices": {"type": "array", "items": {"type": "object", "properties": {"symbol": {"type": "string"}, "usd": {"type": "string"}, "updatedAt": {"type": "string"}, "ageSeconds": {"type": "string"}, "round": {"type": "string"}, "feed": {"type": "string"}}, "required": ["symbol", "usd", "updatedAt", "ageSeconds", "round", "feed"], "additionalProperties": false}}}, "required": ["prices"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}}, "required": ["pool_price_depth", "network_status", "reference_prices"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"pool_price_depth": {"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"pool": "0xabababababababababababababababababababab", "tokenIn": "0x4200000000000000000000000000000000000006", "tokenOut": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "reserveInRaw": "100000000000000000000", "reserveOutRaw": "200000000000", "amountInRaw": "1000000000000000", "amountOutRaw": "1993980", "spotPriceOutPerIn": "2000", "impactIncludingFeeBps": "30.1"}}, "network_status": {"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"gasUsed": "21000", "gasLimit": "30000000", "baseFeeWei": "1000000000", "transactions": "1", "chainId": "8453", "headAgeSeconds": "60"}}, "reference_prices": {"chain": "ethereum", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"prices": [{"symbol": "ETH", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x5f4ec3df9cbd43714fe2740f5e3616155c5b8419"}, {"symbol": "BTC", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0xf4030086522a5beea4988f8ca5b36dbc97bee88c"}, {"symbol": "LINK", "usd": "1", "updatedAt": "1699999940", "ageSeconds": "60", "round": "12", "feed": "0x2c1d072e956affc0d435cb7ac38ef18d24d9127c"}]}}}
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
