---
name: atlas-data-qa
description: Verify emails and domains, enrich a company from its domain, and audit/clean CSV data before import using the ATLAS pay-per-call API (free previews, x402 USDC on Base, no signup or API key). Use when a user asks to check whether an email or domain is safe to send to, clean a lead list, enrich company data, or QA a CSV/XLSX dataset before importing it into a CRM or database.
---

# ATLAS Data QA & Verify

ATLAS is a pay-per-call data service for AI agents and humans. Free previews need no signup, no API key, and store nothing. Paid calls use x402 (USDC on Base); malformed input is refused before settlement and never charged.

Base URL: https://atlas-worker.hosamhosaam5.workers.dev

## Free previews (start here)

Verify up to 10 emails or one domain (truncated evidence):

```bash
curl -s -X POST https://atlas-worker.hosamhosaam5.workers.dev/v1/preview \
  -H 'content-type: application/json' \
  -d '{"emails":["jane@acme.com","info@acme.com"]}'
```

Audit a CSV (QA report up to 100 rows, cleaned output truncated to 10 rows):

```bash
curl -s -X POST https://atlas-worker.hosamhosaam5.workers.dev/preview \
  -H 'content-type: text/csv' --data-binary @data.csv
```

## Paid calls (x402, USDC on Base)

- `POST /v1/verify/email` `{"email":"jane@acme.com"}` — 0.002 USDC
- `POST /v1/verify/emails` `{"emails":[...]}` up to 100 — 0.04 USDC
- `POST /v1/verify/domain` `{"domain":"acme.com"}` — 0.002 USDC
- `POST /v1/enrich/company` `{"domain":"acme.com"}` — 0.008 USDC
- CSV/XLSX QA tiers via `GET /x402/atlas_ai_data_qa_v1` challenge: trial 0.01 USDC/200 rows (once per customer), agent 1 USDC/1,000 rows, standard 15 USDC/5,000 rows.

An unpaid paid-endpoint request returns HTTP 402 with the x402 challenge (amount, network, asset, payTo). Pay with any x402 client and retry with the payment header. Never pay without the user's explicit approval for the amount.

## MCP alternative

Public MCP server (free tools: catalog, CSV QA preview, verify preview, x402 instructions; no auth):
`POST https://atlas-worker.hosamhosaam5.workers.dev/mcp/public`
Registry: `io.github.hosamhosaam5-ops/atlas`

## Honest limits

- Email verification uses syntax, disposable/free/role checks, typo suggestions, and live MX/SPF/DMARC DNS evidence. No SMTP probe; catch-all is unknown; "accept" means low observed risk, not guaranteed delivery.
- Company enrichment is public-source (RDAP, homepage, Wikidata) with per-field provenance; the Wikidata block is explicitly unverified.
- Discovery: https://atlas-worker.hosamhosaam5.workers.dev/llms.txt and /openapi.json
