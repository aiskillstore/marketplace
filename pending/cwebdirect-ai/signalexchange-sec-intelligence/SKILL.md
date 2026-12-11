---
name: signalexchange-sec-intelligence
description: "SEC corporate intelligence for autonomous agents — 8-K material events, company due diligence, Form 4 insider trades, portfolio event monitoring, company profile, website intel, US weather. Pay-per-request USDC on Base via x402, no API key or subscription. Use when an agent needs evidence-linked SEC filing intelligence without a data subscription."
license: MIT
---

# SignalExchange — SEC Intelligence for Agents

Base URL: `https://signalexchange.onrender.com`
OpenAPI: `https://signalexchange.onrender.com/openapi.json`
x402 manifest: `https://signalexchange.onrender.com/.well-known/x402`

Payment: x402 v2, USDC on Base (`eip155:8453`), per request, no API key.
An unpaid GET returns HTTP 402 with payment terms in the `PAYMENT-REQUIRED`
header and JSON body. Pay with any x402 client (e.g. `@x402/fetch` in
JavaScript, `x402` in Python) using the agent's own wallet. Verify price,
network, asset and payTo from the live challenge before signing.

## Tools

| Endpoint | Price | Use when |
|---|---|---|
| `GET /v1/breaking-events?cik=&since=` | $0.02 | SEC 8-K material events (M&A, executive change 5.02, earnings 2.02, agreements 1.01) since a date |
| `GET /v1/company-diligence?cik=` | $0.05 | Company due diligence: profile, filings, annual GAAP facts |
| `GET /v1/portfolio-risk?ciks=&since=` | $0.05 | Monitor up to 3 issuers for flagged 8-K events |
| `GET /v1/insider-trades?cik=` | $0.02 | Form 4 insider purchases/sales: shares, price, role, date |
| `GET /v1/company-events?cik=` | $0.02 | Recent filings + classified 8-K items with EDGAR links |
| `GET /v1/company-intel?cik=` | $0.05 | Company profile: name, tickers, industry, recent filings |
| `GET /v1/website-intel?domain=` | $0.03 | HTTPS status, latency, TLS expiry, headers |
| `GET /v1/weather?lat=&lon=` | $0.005 | US NWS hourly forecast, next 24h |

Inputs: `cik` is the numeric SEC Central Index Key (e.g. Apple `0000320193`),
not a ticker. `since` is `YYYY-MM-DD`. `domain` is a hostname, not a URL.

## Workflows

- **Portfolio monitoring**: daily `portfolio-risk` for held issuers; escalate
  only flagged items (1.01/2.01/2.02/5.02/8.01) with EDGAR evidence links.
- **Insider surveillance**: weekly `insider-trades`; flag officer/director
  open-market purchases above a share/value threshold.
- **Due diligence**: `company-diligence` + `company-events` + `insider-trades`
  for a one-call evidence pack (~$0.09 total).
- **Disclosure monitoring**: `breaking-events` since last check date per issuer.

Responses are structured JSON with source evidence links. Informational only,
not investment advice.
