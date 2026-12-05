---
name: igneos-agent-workflow-critical-path
description: "Calculate critical path, earliest starts and slack for tasks with fixed durations in seconds. Costs 0.01 USDC per call via x402."
---

# Igneos Agent Workflow Critical Path

Calculate critical path, earliest starts and slack for tasks with fixed durations in seconds. Costs 0.01 USDC per call via x402.

## Data source and freshness

Computed from the supplied input; the response schema describes the returned values.

## Request

POST https://igneos.systems/api/v1/agent/workflow-critical-path.php

MCP tool: agent_workflow_critical_path

Price: 0.01 USDC (10000 atomic units).

Example quote request:

```bash
curl -si https://igneos.systems/api/v1/agent/workflow-critical-path.php -H 'Content-Type: application/json' --data '{"tasks":[{"id":"a","deps":[],"duration":2}]}'
```

Input schema:

```json
{"type": "object", "properties": {"tasks": {"type": "array", "items": {"type": "object", "properties": {"id": {"type": "string"}, "deps": {"type": "array", "items": {"type": "string"}}, "duration": {"type": "integer"}}, "required": ["id", "deps", "duration"], "additionalProperties": false}}}, "required": ["tasks"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"duration": {"type": "integer"}, "criticalPath": {"type": "array", "items": {"type": "string"}}, "tasks": {"type": "array", "items": {"type": "object", "properties": {"id": {"type": "string"}, "start": {"type": "integer"}, "slack": {"type": "integer"}}, "required": ["id", "start", "slack"], "additionalProperties": false}}}, "required": ["duration", "criticalPath", "tasks"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"duration": 2, "criticalPath": ["a"], "tasks": [{"id": "a", "start": 0, "slack": 0}]}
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
