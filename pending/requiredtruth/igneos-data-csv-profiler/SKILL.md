---
name: igneos-data-csv-profiler
description: "Use this skill when you need to profile supplied CSV or TSV: row duplicates, column types, nulls, distinct values and numeric statistics in statOrder. No raw rows returned. Costs 0.003 USDC per call via x402."
---

# data csv profiler

Profile supplied CSV or TSV: row duplicates, column types, nulls, distinct values and numeric statistics in statOrder. No raw rows returned.

## Request

POST https://igneos.systems/api/v1/data/csv-profiler.php

MCP tool: data_csv_profiler

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si https://igneos.systems/api/v1/data/csv-profiler.php -H 'Content-Type: application/json' --data '{"text":"x\n1\n2","delimiter":","}'
```

Input schema:

```json
{"type":"object","properties":{"text":{"type":"string"},"delimiter":{"type":"string","enum":[",","\t"]}},"required":["text","delimiter"],"additionalProperties":false}
```

Output schema:

```json
{"type":"object","properties":{"rowCount":{"type":"integer"},"duplicateCount":{"type":"integer"},"statOrder":{"type":"array","items":{"type":"string"}},"columns":{"type":"array","items":{"type":"object","properties":{"name":{"type":"string"},"type":{"type":"string"},"nullCount":{"type":"integer"},"distinctCount":{"type":"integer"},"stats":{"type":"array","items":{"type":"number"}}},"required":["name","type","nullCount","distinctCount","stats"],"additionalProperties":false}}},"required":["rowCount","duplicateCount","statOrder","columns"],"additionalProperties":false}
```

Example output:

```json
{"rowCount":2,"duplicateCount":0,"statOrder":["min","max","mean","median","p95","stddev","outlierCount"],"columns":[{"name":"x","type":"number","nullCount":0,"distinctCount":2,"stats":[1,2,1.5,1.5,2,0.5,0]}]}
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
