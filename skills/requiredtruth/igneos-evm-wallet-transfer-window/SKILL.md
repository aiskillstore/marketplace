---
name: igneos-evm-wallet-transfer-window
description: "Recent inbound and outbound token transfer amounts for a Base wallet over a bounded finalized window. Costs 0.01 USDC per call via x402."
---

# Igneos Evm Wallet Transfer Window

Recent inbound and outbound token transfer amounts for a Base wallet over a bounded finalized window. Costs 0.01 USDC per call via x402.

## Data source and freshness

Base chain observations for state reads, or calculations from the supplied inputs for fee budgets. See returned block and timestamp fields where supplied.

## Request

GET https://igneos.systems/api/v1/evm/wallet-transfer-window.php

MCP tool: evm_wallet_transfer_window

Price: 0.01 USDC (10000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/evm/wallet-transfer-window.php?token=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&wallet=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&blocks=10"
```

Input schema:

```json
{"type": "object", "properties": {"token": {"type": "string"}, "wallet": {"type": "string"}, "blocks": {"type": "string"}}, "required": ["token", "wallet", "blocks"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"wallet": {"type": "string"}, "token": {"type": "string"}, "fromBlock": {"type": "string"}, "incomingRaw": {"type": "string"}, "outgoingRaw": {"type": "string"}, "count": {"type": "string"}, "transfers": {"type": "array", "items": {"type": "object", "properties": {"tx": {"type": "string"}, "logIndex": {"type": "string"}, "block": {"type": "string"}, "from": {"type": "string"}, "to": {"type": "string"}, "amountRaw": {"type": "string"}}, "required": ["tx", "logIndex", "block", "from", "to", "amountRaw"], "additionalProperties": false}}}, "required": ["wallet", "token", "fromBlock", "incomingRaw", "outgoingRaw", "count", "transfers"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"wallet": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "token": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "fromBlock": "4651", "incomingRaw": "1000", "outgoingRaw": "0", "count": "1", "transfers": [{"tx": "0x1212121212121212121212121212121212121212121212121212121212121212", "logIndex": "0", "block": "4660", "from": "0x0000000000000000000000000000000000000000", "to": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "amountRaw": "1000"}]}}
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
