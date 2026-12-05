---
name: igneos-evm-transaction-receipt
description: "Base transaction status, gas used, execution fee and event count. Costs 0.003 USDC per call via x402."
---

# Igneos Evm Transaction Receipt

Base transaction status, gas used, execution fee and event count. Costs 0.003 USDC per call via x402.

## Data source and freshness

Base chain observations for state reads, or calculations from the supplied inputs for fee budgets. See returned block and timestamp fields where supplied.

## Request

GET https://igneos.systems/api/v1/evm/transaction-receipt.php

MCP tool: evm_transaction_receipt

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/evm/transaction-receipt.php?hash=latest"
```

Input schema:

```json
{"type": "object", "properties": {"hash": {"type": "string"}}, "required": ["hash"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"tx": {"type": "string"}, "success": {"type": "boolean"}, "transactionBlock": {"type": "string"}, "gasUsed": {"type": "string"}, "effectiveGasPriceWei": {"type": "string"}, "executionFeeWei": {"type": "string"}, "l1FeeWei": {"type": "string"}, "eventCount": {"type": "string"}}, "required": ["tx", "success", "transactionBlock", "gasUsed", "effectiveGasPriceWei", "executionFeeWei", "l1FeeWei", "eventCount"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"tx": "0x1212121212121212121212121212121212121212121212121212121212121212", "success": true, "transactionBlock": "4660", "gasUsed": "21000", "effectiveGasPriceWei": "1000000000", "executionFeeWei": "21000000000000", "l1FeeWei": "unreported", "eventCount": "0"}}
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
