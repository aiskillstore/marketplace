---
name: igneos-agent-idempotency-batch-audit
description: "Identify repeated operation keys and conflicting payload fingerprints. No action is authorized. Costs 0.008 USDC per call via x402."
---

# Igneos Agent Idempotency Batch Audit

Identify repeated operation keys and conflicting payload fingerprints. No action is authorized. Costs 0.008 USDC per call via x402.

## Data source and freshness

Computed from the supplied input; the response schema describes the returned values.

## Request

POST https://igneos.systems/api/v1/agent/idempotency-batch-audit.php

MCP tool: agent_idempotency_batch_audit

Price: 0.008 USDC (8000 atomic units).

Example quote request:

```bash
curl -si https://igneos.systems/api/v1/agent/idempotency-batch-audit.php -H 'Content-Type: application/json' --data '{"events":[{"key":"a","digest":"0000000000000000000000000000000000000000000000000000000000000000"}]}'
```

Input schema:

```json
{"type": "object", "properties": {"events": {"type": "array", "items": {"type": "object", "properties": {"key": {"type": "string"}, "digest": {"type": "string"}}, "required": ["key", "digest"], "additionalProperties": false}}}, "required": ["events"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"duplicateKeys": {"type": "array", "items": {"type": "string"}}, "conflictingKeys": {"type": "array", "items": {"type": "string"}}, "identicalRepeatKeys": {"type": "array", "items": {"type": "string"}}, "uniqueKeys": {"type": "integer"}}, "required": ["duplicateKeys", "conflictingKeys", "identicalRepeatKeys", "uniqueKeys"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"duplicateKeys": [], "conflictingKeys": [], "identicalRepeatKeys": [], "uniqueKeys": 1}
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
