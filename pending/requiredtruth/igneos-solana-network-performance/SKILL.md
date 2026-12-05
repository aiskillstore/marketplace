---
name: igneos-solana-network-performance
description: "Solana recent performance samples, transaction rate, non-vote transaction count and slot rate. Costs 0.005 USDC per call via x402."
---

# Igneos Solana Network Performance

Solana recent performance samples, transaction rate, non-vote transaction count and slot rate. Costs 0.005 USDC per call via x402.

## Data source and freshness

Solana chain data when the operation reads the network; fee-budget calculations use the supplied inputs. See the returned slots and timestamps where supplied.

## Request

GET https://igneos.systems/api/v1/solana/network-performance.php

MCP tool: solana_network_performance

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/solana/network-performance.php"
```

Input schema:

```json
{"type": "object", "properties": {}, "required": [], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"chain": {"type": "string"}, "data": {"type": "object", "properties": {"samples": {"type": "string"}, "seconds": {"type": "string"}, "transactions": {"type": "string"}, "transactionsPerSecond": {"type": "string"}, "nonVoteTransactions": {"type": "string"}, "slotsPerSecond": {"type": "string"}, "latestSlot": {"type": "string"}}, "required": ["samples", "seconds", "transactions", "transactionsPerSecond", "nonVoteTransactions", "slotsPerSecond", "latestSlot"], "additionalProperties": false}}, "required": ["chain", "data"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"chain": "solana", "data": {"samples": "1", "seconds": "60", "transactions": "12000", "transactionsPerSecond": "200", "nonVoteTransactions": "10000", "slotsPerSecond": "1.66666666666666666666666666666666666666666666666666666666667", "latestSlot": "123456"}}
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
