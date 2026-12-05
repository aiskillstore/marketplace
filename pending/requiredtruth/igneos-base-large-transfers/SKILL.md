---
name: igneos-base-large-transfers
description: "Largest finalized Base ERC-20 transfers by raw amount. Costs 0.01 USDC per call via x402."
---

# Igneos Base Large Transfers

Largest finalized Base ERC-20 transfers by raw amount. Costs 0.01 USDC per call via x402.

## Data source and freshness

Base chain data. See returned block, timestamp and observation fields where supplied.

## Request

GET https://igneos.systems/api/v1/base/large-transfers.php

MCP tool: base_large_transfers

Price: 0.01 USDC (10000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/base/large-transfers.php?token=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&blocks=100&limit=10"
```

Input schema:

```json
{"type": "object", "properties": {"token": {"type": "string", "pattern": "^0x[0-9a-fA-F]{40}$"}, "blocks": {"type": "string"}, "limit": {"type": "string"}}, "required": ["token", "blocks", "limit"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"blockNumber": {"type": "integer", "minimum": 0}, "blockHash": {"type": "string"}, "token": {"type": "string"}, "fromBlock": {"type": "integer", "minimum": 0}, "transferCount": {"type": "integer", "minimum": 0}, "largest": {"type": "array", "items": {"type": "object", "properties": {"from": {"type": "string"}, "to": {"type": "string"}, "amountRaw": {"type": "string"}, "transactionHash": {"type": "string"}, "blockNumber": {"type": "integer", "minimum": 0}, "logIndex": {"type": "integer", "minimum": 0}}, "required": ["from", "to", "amountRaw", "transactionHash", "blockNumber", "logIndex"], "additionalProperties": false}, "maxItems": 20}}, "required": ["blockNumber", "blockHash", "token", "fromBlock", "transferCount", "largest"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"blockNumber": 100, "blockHash": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "token": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "fromBlock": 1, "transferCount": 0, "largest": []}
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
