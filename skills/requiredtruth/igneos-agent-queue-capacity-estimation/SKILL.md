---
name: igneos-agent-queue-capacity-estimation
description: "Estimate steady queue capacity and backlog drain time in minutes. Minus one means no finite drain. Costs 0.005 USDC per call via x402."
---

# Igneos Agent Queue Capacity Estimation

Estimate steady queue capacity and backlog drain time in minutes. Minus one means no finite drain. Costs 0.005 USDC per call via x402.

## Data source and freshness

Computed from the supplied input; the response schema describes the returned values.

## Request

POST https://igneos.systems/api/v1/agent/queue-capacity-estimation.php

MCP tool: agent_queue_capacity_estimation

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si https://igneos.systems/api/v1/agent/queue-capacity-estimation.php -H 'Content-Type: application/json' --data '{"backlog":10,"arrivalsPerMinute":2,"perWorkerPerMinute":3,"workers":2}'
```

Input schema:

```json
{"type": "object", "properties": {"backlog": {"type": "integer"}, "arrivalsPerMinute": {"type": "integer"}, "perWorkerPerMinute": {"type": "integer"}, "workers": {"type": "integer"}}, "required": ["backlog", "arrivalsPerMinute", "perWorkerPerMinute", "workers"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"capacityPerMinute": {"type": "integer"}, "stable": {"type": "boolean"}, "drainMinutes": {"type": "integer"}, "minimumStableWorkers": {"type": "integer"}}, "required": ["capacityPerMinute", "stable", "drainMinutes", "minimumStableWorkers"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"capacityPerMinute": 6, "stable": true, "drainMinutes": 3, "minimumStableWorkers": 1}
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
