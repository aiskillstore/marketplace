---
name: vouch
description: Check an npm or PyPI package before installing it, using Vouch (https://vouch.edge.report), paid per call in USDC on Base over x402 (or prepaid via Stripe MPP card pack). Use before adding a dependency—especially when an LLM suggested the package name—and when you need ok|caution|block verdict with reasons. Screening aid, not a guarantee.
license: MIT
metadata:
  homepage: https://vouch.edge.report
  protocol: x402
  network: eip155:8453
---

# Vouch (package safety, USDC on Base)

Vouch is a pay-per-call HTTP API at `https://vouch.edge.report` for supply-chain screening before `npm install` or `pip install`. Calls settle with [x402](https://www.x402.org/) USDC on Base (chain id 8453). Pay by card via Stripe Machine Payments Protocol (MPP): the HTTP 402 also offers a **$0.50 prepaid pack of 100 checks** ($0.005 each).

Prices below match the live catalog on 2026-12-30. The HTTP 402 response is always authoritative.

## When to use this skill

- Before installing a dependency the agent or user named—especially names an LLM hallucinated or mistyped.
- Before CI or a Dockerfile runs `npm install` / `pip install` on an unfamiliar package.
- When you want a machine-readable **ok | caution | block** verdict with reason codes—not a full audit.

## Paid endpoint

| Method | Path | Params | Price |
|---|---|---|---|
| `GET` | `/v1/package-check` | `ecosystem` (**required**): `npm` \| `pypi`; `name` (**required**); `version` (optional exact version; default registry latest; semver ranges → HTTP 400, not charged); `fresh_days` (optional 1–90, default 30 for “very new”) | **$0.005** |

Example:

```text
GET https://vouch.edge.report/v1/package-check?ecosystem=npm&name=lodash&ref=agent-plugins
```

### Verdicts

| Verdict | Meaning |
|---|---|
| `ok` | Registry and OSV answered; no block/caution reason found. **Not a safety guarantee.** |
| `caution` | Medium/low vuln, deprecated/yanked, typosquat similarity, very new package, or OSV unavailable. |
| `block` | Name/version not found, malware advisory, critical/high vuln, or deprecation naming malware/security. |

Reason codes include: `not_found`, `version_not_found`, `malicious_advisory`, `known_vulnerability_critical`, `known_vulnerability_high`, `known_vulnerability_medium`, `known_vulnerability_low`, `deprecated`, `yanked`, `typosquat_similar`, `very_new_package`, `very_new_version`, `source_unavailable`, and others listed in [llms.txt](https://vouch.edge.report/llms.txt?ref=agent-plugins).

Missing package returns HTTP 200 with `verdict: block` (settled when paid).

Errors: HTTP 400 bad input (not charged); HTTP 503/504 upstream timeout (not charged).

## Free discovery

| Resource | URL |
|---|---|
| Agent map | `GET https://vouch.edge.report/llms.txt` |
| Catalog | `GET https://vouch.edge.report/v1/catalog` |
| x402 manifest | `GET https://vouch.edge.report/.well-known/x402` |

## How to pay (x402)

1. `GET` the package-check URL without payment → **HTTP 402** with `PAYMENT-REQUIRED` header (JSON body mirrors it).
2. Decode `accepts[0]`: `scheme: "exact"`, `network: "eip155:8453"`, USDC amount in 6-decimal atomic units, `asset` = Base USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, `payTo`.
3. Sign with an x402 client holding USDC on Base; retry with `PAYMENT-SIGNATURE`.

### Pay by card (Stripe MPP)

On 402, `WWW-Authenticate: Payment method="stripe"` offers a **$0.50 pack / 100 checks**. Retry with `Authorization: Payment <credential>`. Each paid response returns the next prepaid challenge (`method="vouch-credits"`) and `x-vouch-credits-remaining`.

## MCP

Remote MCP (streamable HTTP):

```text
https://vouch.edge.report/mcp?ref=agent-plugins
```

Tools: `package_check` — returns the paid HTTP URL, price, and how to pay (no charge for the MCP call itself).

## Rules for agents

- Treat Vouch as a **screening aid, not a guarantee** or substitute for your own security review.
- Only pay when policy allows; pay the exact amount from the 402 response.
- Never commit private keys or payment credentials.

## Sister shops

- [Edge Signals](https://signals.edge.report?ref=agent-plugins) — on-chain gas, token-risk, market data.
- [Pathmint](https://pathmint.edge.report?ref=agent-plugins) — vet an x402 seller before you pay.