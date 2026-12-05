---
name: igneos-finance-sec-recent-filings
description: "Use this skill when you need to check recent SEC EDGAR filings by company CIK and optional form type. Costs 0.01 USDC per call via x402."
---

# igneos-finance-sec-recent-filings

Use this skill to check recent SEC EDGAR filings by company CIK and optional form type. Check source timestamps; unavailable data is not a negative finding.

## Request

GET https://igneos.systems/api/v1/finance/sec-recent-filings.php

MCP tool: finance_sec_recent_filings

Price: 0.01 USDC per call. CIK required; form defaults to ALL, limit defaults to 3.

```bash
curl -si 'https://igneos.systems/api/v1/finance/sec-recent-filings.php?cik=320193&form=10-Q&limit=3'
```

## Payment and result

1. Use an authorized x402 V2 client. Decode HTTP 402 PAYMENT-REQUIRED and verify the current resource, network, native USDC asset, recipient, price and expiry against your spending limit.
2. Sign with the wallet and repeat the same request using PAYMENT-SIGNATURE. HTTP 200 returns the result; save PAYMENT-RESPONSE. Do not create another authorization for an uncertain settlement.
3. See https://igneos.systems/openapi.json for complete schemas, or connect to https://igneos.systems/mcp with an x402-aware MCP client.
