---
name: igneos-evm-wallet-exposure-bundle
description: "Base wallet balances, token holdings and spender allowances with the finalized block of each check. Costs 0.1 USDC per call via x402."
---

# Igneos Evm Wallet Exposure Bundle

Base wallet balances, token holdings and spender allowances with the finalized block of each check. Costs 0.1 USDC per call via x402.

## Data source and freshness

Base chain observations for state reads, or calculations from the supplied inputs for fee budgets. See returned block and timestamp fields where supplied.

## Request

GET https://igneos.systems/api/v1/evm/wallet-exposure-bundle.php

MCP tool: evm_wallet_exposure_bundle

Price: 0.1 USDC (100000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/evm/wallet-exposure-bundle.php?wallet=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&tokens=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913%2C0x4200000000000000000000000000000000000006&token=0x833589fcd6edb6e08f4c7c32d4f71b54bda02913&spenders=0x8909dc15e40173ff4699343b6eb8132c65e18ec6%2C0x33128a8fc17869897dce68ed026d694621f6fdfd"
```

Input schema:

```json
{"type": "object", "properties": {"wallet": {"type": "string"}, "tokens": {"type": "string"}, "token": {"type": "string"}, "spenders": {"type": "string"}}, "required": ["wallet", "tokens", "token", "spenders"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"treasury_state": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"wallet": {"type": "string"}, "ethWei": {"type": "string"}, "usdcRaw": {"type": "string"}, "wethRaw": {"type": "string"}, "nonce": {"type": "string"}}, "required": ["wallet", "ethWei", "usdcRaw", "wethRaw", "nonce"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "token_balances": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"wallet": {"type": "string"}, "balances": {"type": "array", "items": {"type": "object", "properties": {"token": {"type": "string"}, "raw": {"type": "string"}, "decimals": {"type": "string"}}, "required": ["token", "raw", "decimals"], "additionalProperties": false}}}, "required": ["wallet", "balances"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}, "allowance_matrix": {"type": "object", "properties": {"chain": {"type": "string"}, "block": {"type": "string"}, "blockHash": {"type": "string"}, "blockTimestamp": {"type": "string"}, "data": {"type": "object", "properties": {"wallet": {"type": "string"}, "token": {"type": "string"}, "allowances": {"type": "array", "items": {"type": "object", "properties": {"spender": {"type": "string"}, "allowanceRaw": {"type": "string"}, "unlimited": {"type": "boolean"}}, "required": ["spender", "allowanceRaw", "unlimited"], "additionalProperties": false}}}, "required": ["wallet", "token", "allowances"], "additionalProperties": false}}, "required": ["chain", "block", "blockHash", "blockTimestamp", "data"], "additionalProperties": false}}, "required": ["treasury_state", "token_balances", "allowance_matrix"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"treasury_state": {"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"wallet": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "ethWei": "1000000000000000000", "usdcRaw": "1000000", "wethRaw": "1000000000000000000", "nonce": "2"}}, "token_balances": {"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"wallet": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "balances": [{"token": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "raw": "1000000", "decimals": "6"}, {"token": "0x4200000000000000000000000000000000000006", "raw": "1000000000000000000", "decimals": "18"}]}}, "allowance_matrix": {"chain": "base", "block": "4660", "blockHash": "0x1212121212121212121212121212121212121212121212121212121212121212", "blockTimestamp": "1700000000", "data": {"wallet": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "token": "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "allowances": [{"spender": "0x8909dc15e40173ff4699343b6eb8132c65e18ec6", "allowanceRaw": "115792089237316195423570985008687907853269984665640564039457584007913129639935", "unlimited": true}, {"spender": "0x33128a8fc17869897dce68ed026d694621f6fdfd", "allowanceRaw": "115792089237316195423570985008687907853269984665640564039457584007913129639935", "unlimited": true}]}}}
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
