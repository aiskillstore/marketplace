---
name: igneos-base-name-resolve
description: "Basenames lookup for up to 50 entries per call: .base.eth names to Base addresses and addresses to their primary name, checked both ways, read from Base's on-chain registry at a finalized block. Costs 0.002 USDC per call via x402."
---

# Igneos Base Name Resolve

Basenames lookup for up to 50 entries per call: .base.eth names to Base addresses and addresses to their primary name, checked both ways, read from Base's on-chain registry at a finalized block. Costs 0.002 USDC per call via x402.

## Data source and freshness

Base chain data. See returned block, timestamp and observation fields where supplied.

## Request

GET https://igneos.systems/api/v1/base/name-resolve.php

MCP tool: base_name_resolve

Price: 0.002 USDC (2000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/base/name-resolve.php?queries=alice.base.eth%2C0x1111111111111111111111111111111111111111"
```

Input schema:

```json
{"type": "object", "required": ["queries"], "additionalProperties": false, "properties": {"queries": {"type": "string", "maxLength": 3200, "description": "1-50 comma-separated .base.eth names or 0x addresses"}}}
```

Output schema:

```json
{"type": "object", "additionalProperties": false, "required": ["chainId", "blockNumber", "blockHash", "observedAt", "methodVersion", "results"], "properties": {"chainId": {"type": "integer", "enum": [8453]}, "blockNumber": {"type": "integer", "minimum": 0}, "blockHash": {"type": "string", "pattern": "^0x[0-9a-f]{64}$"}, "observedAt": {"type": "string"}, "methodVersion": {"type": "string"}, "results": {"type": "array", "maxItems": 50, "items": {"type": "object", "additionalProperties": false, "required": ["query", "kind", "name", "address", "forwardVerified"], "properties": {"query": {"type": "string"}, "kind": {"type": "string", "enum": ["name", "address"]}, "name": {"type": ["string", "null"]}, "address": {"type": ["string", "null"], "pattern": "^0x[0-9a-f]{40}$"}, "forwardVerified": {"type": ["boolean", "null"]}}}}}}
```

Illustrative example output (not a live observation):

```json
{"chainId": 8453, "blockNumber": 23000000, "blockHash": "0xabababababababababababababababababababababababababababababababab", "observedAt": "2025-11-29T00:00:00Z", "methodVersion": "base-name-resolve/1", "results": [{"query": "alice.base.eth", "kind": "name", "name": "alice.base.eth", "address": "0x1111111111111111111111111111111111111111", "forwardVerified": null}, {"query": "0x1111111111111111111111111111111111111111", "kind": "address", "name": "alice.base.eth", "address": "0x1111111111111111111111111111111111111111", "forwardVerified": true}]}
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
