---
name: igneos-email-smtp-delivery-status
description: "Use this skill when classifying an observed SMTP delivery response and deciding whether a failed email can be retried. Costs 0.003 USDC per call via x402."
---

# SMTP delivery status

Use this skill when classifying an observed SMTP delivery response and deciding whether a failed email can be retried.

## Request

GET https://igneos.systems/api/v1/email/smtp-delivery-status.php

MCP tool: `email_smtp_delivery_status`.

Price: 0.003 USDC per call. The current payment quote determines the exact available networks and recipient.

Inputs (all required): `smtpCode`: SMTP reply code; `enhancedCode`: enhanced SMTP status code.

```bash
curl -si 'https://igneos.systems/api/v1/email/smtp-delivery-status.php?smtpCode=451&enhancedCode=4.3.0'
```

Illustrative result for those inputs:

```json
{
  "category": "temporary_failure",
  "retryable": true,
  "stopAutomaticRetry": false
}
```

## Pay and retrieve

1. Use an x402 V2-compatible wallet and client with an approved spending limit.
2. Request the URL above without payment. On HTTP 402, decode PAYMENT-REQUIRED and verify the resource, asset, network, exact amount, recipient and expiry.
3. Have the wallet sign the payment authorization and repeat the same request with PAYMENT-SIGNATURE. HTTP 200 returns the result; retain PAYMENT-RESPONSE as the settlement receipt. Do not sign a second payment after an uncertain outcome.
4. Alternatively connect the Streamable HTTP MCP server at https://igneos.systems/mcp and use a compatible x402 MCP payment client. See https://igneos.systems/openapi.json for the full contract.
