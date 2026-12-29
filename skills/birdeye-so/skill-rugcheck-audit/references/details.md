<!-- Generated from src/workflows/skill-rugcheck-audit/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# RugCheck Audit: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-rugcheck-audit`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.overview` | `GET /defi/token_overview` | [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview) | 18 CU base (21 CU when includes=money_flow) | Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU |
| `token.security` | `GET /defi/token_security` | [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security) | 30 CU fixed | Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table) |
| `token.holders` | `GET /defi/v3/token/holder` | [Token - Holder (V3)](https://data.birdeye.so/docs/data-api/holder/get-defi-v3-token-holder) | 30 CU fixed | Fixed: 30 CU |
| `token.holder-profile` | `GET /token/v1/holder-profile` | [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile) | 30 CU fixed | Fixed: 30 CU |
| `token.liquidity-history` | `GET /defi/v3/liquidity/history/token` | [Liquidity History - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-history-token) | Provisional 3x base (60 CU at 1m, 150 CU at 4h, 600 CU at 1D for count <= 100) | Dynamic-by-resolution: ceil(base * depth * lookback), base 20/50/200 CU (1m/4h/1D), depth x1 (<=100), lookback x1 (<1d), x1.5 (1-100d), x3 (>100d) |

## Step-by-step specification

### 1 · `overview`

- **CLI operation & wire endpoint**: `token.overview` (`GET /defi/token_overview`)
- **Official Birdeye reference**: [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 18 CU base (21 CU when includes=money_flow) *(upstream: Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU)*
- **Request parameters**: `address`.
- **Extracted fields & units**: Market cap, FDV, current USD liquidity, 24h USD volume.
- **Missing or failure behavior**: Empty overview stops dependent token steps.

### 2 · `security`

- **CLI operation & wire endpoint**: `token.security` (`GET /defi/token_security`)
- **Official Birdeye reference**: [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table))*
- **Request parameters**: `address`.
- **Extracted fields & units**: `mintable`, `freezeable`, `mintBasis`, `freezeBasis`, `top10AccountShare` (0..1 fraction; multiply by 100 for `%`).
- **Missing or failure behavior**: Records unverified honeypot/LP-lock notice in `findings[0].missing`.

### 3 · `holders`

- **CLI operation & wire endpoint**: `token.holders` (`GET /defi/v3/token/holder`)
- **Official Birdeye reference**: [Token - Holder (V3)](https://data.birdeye.so/docs/data-api/holder/get-defi-v3-token-holder)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `address`, `mode: "wallet"`, `limit: 20`.
- **Extracted fields & units**: Top 20 holder wallets (`owner`, `ui_amount`).
- **Missing or failure behavior**: Appends to `data.missing` on failure.

### 4 · `profile`

- **CLI operation & wire endpoint**: `token.holder-profile` (`GET /token/v1/holder-profile`)
- **Official Birdeye reference**: [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `interval: "1h"`.
- **Extracted fields & units**: Per-tag `holder_count`, `percent_of_supply` (`0..100%`), and 1h buy/sell USD.
- **Missing or failure behavior**: Appends to `data.missing` on failure.

### 5 · `liquidity`

- **CLI operation & wire endpoint**: `token.liquidity-history` (`GET /defi/v3/liquidity/history/token`)
- **Official Birdeye reference**: [Liquidity History - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-history-token)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: Provisional 3x base (60 CU at 1m, 150 CU at 4h, 600 CU at 1D for count <= 100) *(upstream: Dynamic-by-resolution: ceil(base * depth * lookback), base 20/50/200 CU (1m/4h/1D), depth x1 (<=100), lookback x1 (<1d), x1.5 (1-100d), x3 (>100d))*
- **Request parameters**: `address`, `resolution: "4h"`, `time: to`, `direction: "back"`, `count: min(100, ceil((to - from)/14400))`.
- **Extracted fields & units**: Produces `{ kind: "liquidity-change", liquidityChangePct (decimal string), snapshots }`.
- **Missing or failure behavior**: Fewer than 2 snapshots leaves `liquidityChangePct: null`.

## Complete derivations and rules

**Decision rules: Authority, Cohort, and Measured Liquidity-Change Rules**

### 1. Historical liquidity change equation

Given valid sorted snapshots $(t_0, L_0), \dots, (t_{m-1}, L_{m-1})$ from `/defi/v3/liquidity/history/token` with $m \ge 2$ and $L_0 > 0$ (evaluated in exact `BigNumber` decimal arithmetic):

$$\Delta L_{\%} = \left(\frac{L_{m-1}}{L_0} - 1\right) \times 100$$

If $m < 2$ or $L_0 \le 0$, `liquidityChangePct` is `null` and `missing` records `Need at least two liquidity snapshots`.

### 2. Authority & non-overlapping cohort discipline

- **Authorities**: explicit booleans take precedence; on Solana, present `ownerAddress: null` / `freezeAuthority: null` (or all-ones freeze sentinel) means inactive, while absent properties stay `null` (`unknown`).
- **Cohorts**: `dev`, `sniper`, `bundler`, and `insider` shares from `holder-profile` are reported individually and never summed into a single percentage because wallets can hold multiple Birdeye tags.
- **No synthetic Safe verdict**: `compositeSafetyScore` stays `null`, and unverified honeypot/LP-lock checks are always listed in `missing`.

## Extended notes and edge cases

### Why declining `liquidity_usd` does not prove an LP withdrawal

In constant-product or concentrated-liquidity AMMs (e.g. Raydium, Orca, Pump AMM) paired against SOL or USDC, USD pool liquidity $L_{\text{usd}} = V_{\text{token,usd}} + V_{\text{quote,usd}}$ falls automatically when the token's USD price drops (or when SOL's USD price drops), even if zero LP tokens were burned or withdrawn. Treat a negative `liquidityChangePct` as a depth contraction signal requiring pool/mint-burn inspection (`skill-lp-analysis` or `token mint-burn`), never as proof that the developer pulled LP.

## Output field dictionary

### Envelope invariants

- `schemaVersion`: integer `1`.
- `data.status` and `meta.coverage`: `"complete-for-requested-scope"` (CLI exit code `0`) when every planned step and required check succeeded, or `"partial"` (CLI exit code `5`) when any step failed, returned empty, truncated pages, or left required observations unknown. Always parse stdout JSON on exit code `5`.
- `data.missing`: array explaining every skipped, truncated, or unavailable step or metric.
- `meta.retrievedAt`: ISO-8601 UTC retrieval timestamp.
- `meta.cu`: local SQLite ledger reservation summary (`attempts`, `estimatedCu`, `uncertainCu`).
- `--short` behavior: compacts large raw `data.sources` arrays to 5 preview items on stdout (`meta.outputTruncation`) while preserving full derived findings and full SQLite history.

### Skill-specific fields

| JSON path | Type | Meaning |
| --- | --- | --- |
| `data.skillAnalysis.findings[]` (`kind: "security-evidence"`) | `object` | Authority controls, `top10AccountShare` (`0..1`), and explicit `missing` audit gaps. |
| `data.skillAnalysis.findings[]` (`kind: "liquidity-change"`) | `object` | `{ liquidityChangePct (string \| null), snapshots (integer), sourceIds, missing, basis }`. |
| `data.metrics[]` | `array` | Normalized overview metrics and per-cohort `token.holder-profile` rows. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
