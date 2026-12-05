---
name: igneos-finance-treasury-cash-balance
description: "Use this skill when you need the latest US Treasury General Account closing balance, prior balance, and change. Costs 0.005 USDC per call via x402."
---

# Igneos Finance Treasury Cash Balance

US Treasury cash balance: Returns the Treasury General Account closing balance from the latest Daily Treasury Statement, the prior statement's balance and the change, in millions of dollars. No input needed. Use it for liquidity dashboards, macro research and market reports. Costs 0.005 USDC per call via x402.

## Data source and freshness

Reads the US Treasury Daily Treasury Statement. Compare the response dates to check freshness.

## Request

GET https://igneos.systems/api/v1/finance/treasury-cash-balance.php

MCP tool: finance_treasury_cash_balance

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/finance/treasury-cash-balance.php"
```

Input schema:

```json
{"type": "object", "properties": {}, "required": [], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"date": {"type": "string"}, "closingBalanceUsdMillions": {"type": "string"}, "priorDate": {"type": "string"}, "priorClosingBalanceUsdMillions": {"type": "string"}, "changeUsdMillions": {"type": "string"}, "account": {"type": "string"}, "source": {"type": "string"}}, "required": ["date", "closingBalanceUsdMillions", "priorDate", "priorClosingBalanceUsdMillions", "changeUsdMillions", "account", "source"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"date": "2027-01-14", "closingBalanceUsdMillions": "812345", "priorDate": "2027-01-13", "priorClosingBalanceUsdMillions": "800000", "changeUsdMillions": "12345", "account": "Treasury General Account", "source": "US Treasury Daily Treasury Statement"}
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
