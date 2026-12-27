---
name: supplier-payment-preflight
description: "Supplier payment preflight lite ($0.009/call): format/duplicate/anomaly only — no bank, account-holder, company or sanctions check; not a payment authorization. IBAN format/BBAN/mod-97 (masked, never re-emitted in full), RF checksum, duplicate fingerprint and amount anomaly vs buyer-supplied history (max 500), due-date age; allow only with expected_iban match or clean supplied history, otherwise review. Use before paying a supplier invoice or after bank-details change; premium supplier-payment-screen-eu $0.059 adds company/sanctions."
license: MIT
compatibility: Needs an x402-capable HTTP client and a Base wallet holding USDC. No account, API key or subscription.
metadata:
  publisher: xsi
  endpoint: https://api.xsi-ai.com/v1/supplier-payment-preflight
  pricing-checked: "2026-12-21 Europe/Brussels"
---

# Supplier Payment Preflight lite (x402)

Pay-per-call API by XSI-AI, sold only via x402 (USDC on Base, eip155:8453).
Endpoint: `POST https://api.xsi-ai.com/v1/supplier-payment-preflight`
Price read live on 2026-12-21: **$0.009 per call** lite for 1 invoice payment
(HTTP 402 amount `9000` micro-USDC). Price check 2026-12-21: signed lite decision at $0.009/call, below Synthora pago-seguro at $0.0095/call; scopes differ (Synthora covers BEC/company signals, XSI lite is format/duplicate/anomaly only). Scale: lite $0.009 -> supplier-payment-screen-eu $0.059 premium adds company + EU/OFAC/UK sanctions screening. Always re-read the live 402 amount,
asset and recipient before authorizing a payment; never transfer funds
manually.

## When to use it

- An agent or accounts-payable workflow is about to pay a supplier invoice
  and wants the beneficiary IBAN format/checksum verified, plus a
  duplicate-invoice and amount-anomaly check against prior invoices it
  supplies itself.
- A payment needs a named allow/review/block decision with reasons before
  a human or a payment tool acts on it.

## When not to use it

- You need bank, account-holder, company or sanctions verification:
  this lite check does none of those (use supplier-payment-screen-eu
  $0.059 premium for company/sanctions). An `allow` decision is not a
  payment authorization and does not prove the account belongs to the
  supplier; allow requires an expected_iban match or clean supplied
  history, otherwise the decision is review.
- Your history is incomplete: duplicate and anomaly checks only see the
  buyer-supplied `history` (max 500 entries), which is not stored.

## How to call it

1. POST the JSON body unpaid first. Invalid input (including `{}`) is
   rejected free with HTTP 400 before payment, with the input schema and
   an example in the response. Fix the input and retry.
2. A valid unpaid POST returns HTTP 402 with the exact amount, asset,
   network and recipient. Check the amount is `9000` (or stop and
   re-read the current price if it differs) before signing.
3. Retry the same POST with the x402 payment and a private
   `Idempotency-Key` (16–128 characters). Reusing the same key with the
   same route and identical body within 24h returns the settled result
   without a second charge. A failed execution is not settled.

Example body (illustrative values):

```json
{
  "supplier_id": "acme-sas",
  "invoice_number": "INV-2026-001",
  "amount_cents": 125000,
  "currency": "EUR",
  "iban": "FR1420041010050500013M02606",
  "expected_iban": "FR1420041010050500013M02606",
  "supplier_country": "FR"
}
```

Optional fields: `expected_iban` (trusted IBAN for this supplier;
mismatch = block), `supplier_country` (ISO alpha-2; IBAN-country
mismatch = review), `rf_reference`, `due_date` (ISO date), and
`history` (prior invoices, max 500, body max 256 KiB). Supported
currencies: EUR, USD, GBP, CHF, SEK, NOK, DKK, PLN, CZK, HUF, RON,
BGN, ISK (lowercase normalized to uppercase). `amount_cents` is a positive
integer in minor units; floats are rejected free.

Runnable example with a spend cap:
https://github.com/xsi-hq/xsi-agent-tools/blob/main/examples/supplier-payment-preflight.mjs

## Limits

- Format/duplicate/anomaly only: IBAN/RF checksum validity does not
  prove the account exists or belongs to the named supplier; no bank,
  account-holder, company or sanctions check.
- The IBAN is masked in output and never echoed in full; input history
  is buyer-supplied, may be incomplete, and is not stored.
- Prices can change: the live HTTP 402 amount is authoritative.

Support: bilal@xsi-ai.com (include endpoint, HTTP status, call time and
Base transaction hash if paid). Catalogue: https://xsi-ai.com/llms.txt
