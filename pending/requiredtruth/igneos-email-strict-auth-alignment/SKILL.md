---
name: igneos-email-strict-auth-alignment
description: "Use this skill when checking strict SPF and DKIM domain alignment from observed authentication results. Costs 0.005 USDC per call via x402."
---

# Strict email authentication alignment

Use this skill when checking strict SPF and DKIM domain alignment from observed authentication results.

## Request

GET https://igneos.systems/api/v1/email/strict-auth-alignment.php

MCP tool: `email_strict_auth_alignment`.

Price: 0.005 USDC per call. The current payment quote determines the exact available networks and recipient.

Inputs (all required): `fromDomain`, `spfDomain`, `dkimDomain`: observed domains; `spfResult`, `dkimResult`: observed authentication results.

```bash
curl -si 'https://igneos.systems/api/v1/email/strict-auth-alignment.php?fromDomain=example.com&spfDomain=example.com&dkimDomain=example.net&spfResult=pass&dkimResult=fail'
```

Illustrative result for those inputs:

```json
{
  "strictSpfAligned": true,
  "strictDkimAligned": false,
  "verdict": "aligned"
}
```

## Pay and retrieve

1. Use an x402 V2-compatible wallet and client with an approved spending limit.
2. Request the URL above without payment. On HTTP 402, decode PAYMENT-REQUIRED and verify the resource, asset, network, exact amount, recipient and expiry.
3. Have the wallet sign the payment authorization and repeat the same request with PAYMENT-SIGNATURE. HTTP 200 returns the result; retain PAYMENT-RESPONSE as the settlement receipt. Do not sign a second payment after an uncertain outcome.
4. Alternatively connect the Streamable HTTP MCP server at https://igneos.systems/mcp and use a compatible x402 MCP payment client. See https://igneos.systems/openapi.json for the full contract.
