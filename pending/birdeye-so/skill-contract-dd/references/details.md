<!-- Generated from src/workflows/skill-contract-dd/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Contract Due-Diligence Score: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-contract-dd`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.overview` | `GET /defi/token_overview` | [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview) | 18 CU base (21 CU when includes=money_flow) | Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU |
| `token.security` | `GET /defi/token_security` | [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security) | 30 CU fixed | Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table) |
| `token.holder-distribution` | `GET /holder/v1/distribution` | [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution) | 30 CU fixed | Fixed: 30 CU |
| `market.ohlcv` | `GET /defi/v3/ohlcv` | [OHLCV V3](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv) | 100 CU provisional upper bound | Dynamic by candle count: <=100: 25 CU; <=300: 30 CU; <=1000: 40 CU; <=2000: 75 CU; <=5000: 100 CU |

## Step-by-step specification

### 1 · `overview`

- **CLI operation & wire endpoint**: `token.overview` (`GET /defi/token_overview`)
- **Official Birdeye reference**: [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 18 CU base (21 CU when includes=money_flow) *(upstream: Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU)*
- **Request parameters**: `address`.
- **Extracted fields & units**: `price`, `liquidity`, `v24hUSD`, `marketCap`, `fdv` (USD), `priceChange24hPercent` (`%`).
- **Missing or failure behavior**: Contract mismatch or empty overview blocks subsequent steps for the token.

### 2 · `security`

- **CLI operation & wire endpoint**: `token.security` (`GET /defi/token_security`)
- **Official Birdeye reference**: [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table))*
- **Request parameters**: `address`.
- **Extracted fields & units**: `mintable`, `freezeable`, `mintBasis`, `freezeBasis`, `mutableMetadata`, and `top10AccountShare` (raw fraction in `security-evidence`, `%` in `data.metrics`).
- **Missing or failure behavior**: Always appends `Honeypot simulation and LP-lock verification are not provided by these steps.` to `findings[].missing`.

### 3 · `distribution`

- **CLI operation & wire endpoint**: `token.holder-distribution` (`GET /holder/v1/distribution`)
- **Official Birdeye reference**: [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `mode: "top"`, `top_n: 10`, `address_type: "wallet"`, `limit: 10`.
- **Extracted fields & units**: Top-10 owner wallets and `summary.percent_of_supply` (`0..100%`).
- **Missing or failure behavior**: Recorded in `data.missing` if unavailable.

### 4 · `candles`

- **CLI operation & wire endpoint**: `market.ohlcv` (`GET /defi/v3/ohlcv`)
- **Official Birdeye reference**: [OHLCV V3](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv)
- **Active mode & max calls**: Default (omitted with `--skip-kline`); max calls per run: 1
- **CU reservation**: 100 CU provisional upper bound *(upstream: Dynamic by candle count: <=100: 25 CU; <=300: 30 CU; <=1000: 40 CU; <=2000: 75 CU; <=5000: 100 CU)*
- **Request parameters**: `address`, `type: resolution` (default `15m`), `time_from: from`, `time_to: to`.
- **Extracted fields & units**: Produces `findings[]` entry `{ kind: "kline", pattern, score, trend, drawdown, observedSupport, observedResistance }`.
- **Missing or failure behavior**: Requires `<= 5000` intervals at preflight and `>= 8` closed bars at runtime.

## Complete derivations and rules

**Decision rules: Authority Resolution and Scope-Separated Concentration**

### 1. Solana authority resolution (`securityControls`)

Explicit provider booleans (`mintable` / `isMintable`, `freezeable`) take precedence. When absent on Solana, authority fields resolve deterministically:

$$\text{active}(\texttt{auth}) = \begin{cases} \text{false (inactive / revoked)} & \text{if property exists and } \texttt{auth} = \text{null} \text{ (or all-ones } \texttt{111...111} \text{ for freeze)} \\ \text{true (active)} & \text{if property is a valid 32-byte Solana Base58 address} \\ \text{null (unknown)} & \text{if property is absent or malformed} \end{cases}$$

### 2. Concentration scope separation

- **Token-account share**: $S_{\text{acct},10} = 100 \times \texttt{security.top10HolderPercent}$ (fraction $\to \%$).
- **Owner-wallet share**: $S_{\text{wallet},10} = \texttt{distribution.summary.percent\_of\_supply}$ (already $0..100\%$, `address_type = "wallet"`).
- `compositeSafetyScore` is always `null` because bytecode auditing, sell simulation, and LP-lock verification are outside these steps. When Step 4 runs, closed candles follow the 11-pattern classifier in [the extended notes below](#extended-notes-and-edge-cases).

## Extended notes and edge cases

### Why `data.status` is `partial` (exit code 5) even when all 4 HTTP calls succeed

Despite the historical title *Contract Due-Diligence Score*, this skill intentionally refuses to emit a composite safety number (`compositeSafetyScore: null`). `security-evidence.missing` always records unverified honeypot simulation and LP-lock checks, which propagates `meta.coverage = "partial"` and CLI exit code `5`. Always parse stdout JSON on exit `5` rather than treating it as a failed command.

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
| `data.skillAnalysis.findings[]` (`kind: "security-evidence"`) | `object` | `{ compositeSafetyScore: null, mintable, freezeable, mintBasis, freezeBasis, top10AccountShare (0..1 fraction), missing }`. |
| `data.skillAnalysis.findings[]` (`kind: "kline"`) | `object` (optional) | Closed-candle pattern classification and 0-100 chart heuristic score (omitted with `--skip-kline`). |
| `data.metrics[]` | `array` | Normalized overview, security (`top10HolderPct` in `%`), and top-10 wallet distribution metrics. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
