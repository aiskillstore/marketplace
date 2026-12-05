---
name: igneos-paper-trading-positions
description: "Read up to ten active paper positions belonging to the verified paying wallet, with P&L and ROI. Costs 0.002 USDC per call via x402."
---

# Igneos Paper Trading Positions

Read up to ten active paper positions belonging to the verified paying wallet, with P&L and ROI. Costs 0.002 USDC per call via x402.

## Data source and freshness

Computed from the supplied input; the response schema describes the returned values.

## Request

POST https://igneos.systems/api/v1/paper-trading/positions.php

MCP tool: paper_trading_positions

Price: 0.002 USDC (2000 atomic units).

Example quote request:

```bash
curl -si https://igneos.systems/api/v1/paper-trading/positions.php -H 'Content-Type: application/json' --data '{"afterSlot":0}'
```

Input schema:

```json
{"type": "object", "properties": {"afterSlot": {"type": "integer", "minimum": 0, "maximum": 1000}}, "required": ["afterSlot"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"positions": {"type": "array", "items": {"type": "object", "properties": {"positionId": {"type": "string", "pattern": "^[0-9a-f]{64}$"}, "slot": {"type": "integer", "minimum": 1, "maximum": 1000}, "symbol": {"type": "string", "enum": ["BTC", "ETH", "LINK"]}, "side": {"type": "string", "enum": ["long", "short"]}, "marginUsd": {"type": "string", "pattern": "^(?:0|[1-9][0-9]{0,8})(?:\\.[0-9]{1,8})?$"}, "leverage": {"type": "string", "pattern": "^(?:0|[1-9][0-9]{0,8})(?:\\.[0-9]{1,8})?$"}, "entryUsd": {"type": "string"}, "lastKnown": {"type": "object", "properties": {"markUsd": {"type": "string"}, "notionalUsd": {"type": "string"}, "quantity": {"type": "string"}, "pnlUsd": {"type": "string"}, "roiPct": {"type": "string"}, "oracle": {"type": "object", "properties": {"symbol": {"type": "string"}, "usd": {"type": "string"}, "updatedAt": {"type": "integer"}, "feed": {"type": "string"}, "round": {"type": "string"}}, "required": ["symbol", "usd", "updatedAt", "feed", "round"], "additionalProperties": false}, "simulationOnly": {"type": "boolean"}}, "required": ["markUsd", "notionalUsd", "quantity", "pnlUsd", "roiPct", "oracle", "simulationOnly"], "additionalProperties": false}, "openedAt": {"type": "integer"}, "expiresAt": {"type": "integer"}, "status": {"type": "string"}, "renewalReconciliationRequired": {"type": "boolean"}}, "required": ["positionId", "slot", "symbol", "side", "marginUsd", "leverage", "entryUsd", "lastKnown", "openedAt", "expiresAt", "status"], "additionalProperties": false}}, "nextAfterSlot": {"type": ["integer", "null"]}, "simulationOnly": {"type": "boolean"}, "model": {"type": "string"}}, "required": ["positions", "nextAfterSlot", "simulationOnly", "model"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"positions": [{"positionId": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "slot": 1, "symbol": "BTC", "side": "long", "marginUsd": "100", "leverage": "2", "entryUsd": "100000", "lastKnown": {"markUsd": "100000", "notionalUsd": "200", "quantity": "0.002", "pnlUsd": "0", "roiPct": "0", "oracle": {"symbol": "BTC", "usd": "100000", "updatedAt": 1796200000, "feed": "0xf4030086522a5beea4988f8ca5b36dbc97bee88c", "round": "123"}, "simulationOnly": true}, "openedAt": 1796200000, "expiresAt": 1796286400, "status": "active"}], "nextAfterSlot": null, "simulationOnly": true, "model": "linear mark-to-market; excludes fees, funding and liquidation"}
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
