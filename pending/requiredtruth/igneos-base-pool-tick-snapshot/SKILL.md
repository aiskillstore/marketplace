---
name: igneos-base-pool-tick-snapshot
description: "Base Uniswap V3 pool tick, square-root price and active liquidity at a finalized block. Costs 0.003 USDC per call via x402."
---

# Igneos Base Pool Tick Snapshot

Base Uniswap V3 pool tick, square-root price and active liquidity at a finalized block. Costs 0.003 USDC per call via x402.

## Data source and freshness

Base chain data. See returned block, timestamp and observation fields where supplied.

## Request

GET https://igneos.systems/api/v1/base/pool-tick-snapshot.php

MCP tool: base_pool_tick_snapshot

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/base/pool-tick-snapshot.php?tokenA=0x4200000000000000000000000000000000000006&tokenB=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&fee=500"
```

Input schema:

```json
{"type": "object", "properties": {"tokenA": {"type": "string", "pattern": "^0x[0-9a-fA-F]{40}$"}, "tokenB": {"type": "string", "pattern": "^0x[0-9a-fA-F]{40}$"}, "fee": {"type": "string", "enum": ["100", "500", "3000", "10000"], "default": "500"}}, "required": ["tokenA", "tokenB"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"chainId": {"type": "integer"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "token0": {"type": "string"}, "token1": {"type": "string"}, "fee": {"type": "string"}, "pool": {"type": "string"}, "status": {"type": "string", "enum": ["observed", "uninitialized", "not_found"]}, "sqrtPriceX96": {"type": "string"}, "tick": {"type": "integer"}, "liquidityRaw": {"type": "string"}, "unlocked": {"type": "boolean"}}, "required": ["chainId", "block", "blockHash", "blockTimestamp", "token0", "token1", "fee", "pool", "status", "sqrtPriceX96", "tick", "liquidityRaw", "unlocked"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"chainId": 8453, "block": "291", "blockHash": "0xabababababababababababababababababababababababababababababababab", "blockTimestamp": "1193046", "token0": "0x4200000000000000000000000000000000000006", "token1": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "fee": "500", "pool": "0x0000000000000000000000000000000000000001", "status": "observed", "sqrtPriceX96": "79228162514264337593543950336", "tick": -25, "liquidityRaw": "123456", "unlocked": true}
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
