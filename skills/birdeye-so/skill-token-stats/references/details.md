<!-- Generated from src/workflows/skill-token-stats/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Stats: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-token-stats`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.overview` | `GET /defi/token_overview` | [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview) | 18 CU base (21 CU when includes=money_flow) | Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU |
| `token.trade-data` | `GET /defi/v3/token/trade-data/single` | [Token - Trade Data (Single)](https://data.birdeye.so/docs/data-api/stats/get-defi-v3-token-trade-data-single) | 12 CU fixed | Fixed: 12 CU on endpoint page (10 CU in earlier CU summary table) |

## Step-by-step specification

### 1 · `overview`

- **CLI operation & wire endpoint**: `token.overview` (`GET /defi/token_overview`)
- **Official Birdeye reference**: [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 18 CU base (21 CU when includes=money_flow) *(upstream: Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU)*
- **Request parameters**: `address` (no `includes=money_flow`, so base 18 CU applies).
- **Extracted fields & units**: `price` (USD), `marketCap` (USD), `fdv` (USD), `liquidity` (USD), `holder` (provider holder count).
- **Missing or failure behavior**: Missing `priceUsd`, `marketCapUsd`, `liquidityUsd`, or `holders` appends `<field> unavailable` to `missing`.

### 2 · `activity`

- **CLI operation & wire endpoint**: `token.trade-data` (`GET /defi/v3/token/trade-data/single`)
- **Official Birdeye reference**: [Token - Trade Data (Single)](https://data.birdeye.so/docs/data-api/stats/get-defi-v3-token-trade-data-single)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 12 CU fixed *(upstream: Fixed: 12 CU on endpoint page (10 CU in earlier CU summary table))*
- **Request parameters**: `address`, `frames: statsFrames` (1..8 unique frames, default `["1h", "24h"]`), `ui_amount_mode: "raw"`.
- **Extracted fields & units**: Per-frame USD volumes, percentage price change, integer trade count, and active unique wallets.
- **Missing or failure behavior**: Missing `<frame> volume` or `<frame> trade count` is recorded in `findings[0].missing` (`status: "partial"`).

## Complete derivations and rules

**Decision rules: Rolling-Window Alignment and Non-Additivity**

The report aligns two distinct Birdeye endpoints without conflating field names or adding nested windows:

- **Wire field mapping** on `/defi/v3/token/trade-data/single` for frame $f \in \{\texttt{1m}, \texttt{5m}, \texttt{15m}, \texttt{30m}, \texttt{1h}, \texttt{2h}, \texttt{4h}, \texttt{8h}, \texttt{24h}\}$:
  - Price change: $\texttt{price\_change\_}f\texttt{\_percent}$ (percentage points)
  - Volumes (USD): $V_f = \texttt{volume\_}f\texttt{\_usd}$, $V_{\text{buy},f} = \texttt{volume\_buy\_}f\texttt{\_usd}$, $V_{\text{sell},f} = \texttt{volume\_sell\_}f\texttt{\_usd}$
  - Counts: $T_f = \texttt{trade\_}f$ *(note: `trade_<f>_count` belongs to Token List V3, not Trade Data)*, $W_f = \texttt{unique\_wallet\_}f$
- **Nested window invariant**: for $f_1 < f_2$ (e.g. $\text{1h} \subset \text{24h}$), the 1h interval is a subset of the 24h interval; never compute $V_{1\text{h}} + V_{24\text{h}}$. To compare pace, compare hourly run-rate $V_{1\text{h}}$ against $V_{24\text{h}} / 24$.
- **Valuation separation**: when `marketCapUsd` is `null` (circulating supply unknown upstream), keep it `null` rather than substituting `fdvUsd`.

## Extended notes and edge cases

### Derived pace comparison (for agent commentary)

When both `1h` and `24h` windows are present and $V_{24\text{h}} > 0$, you may contextualize recent activity acceleration via the 1h-to-24h average hourly pace ratio:

$$\text{Pace}_{1\text{h}/24\text{h}} = \frac{V_{1\text{h}}}{V_{24\text{h}} / 24} = \frac{24 \cdot V_{1\text{h}}}{V_{24\text{h}}}, \qquad \text{NetBuy}_f = V_{\text{buy},f} - V_{\text{sell},f}$$

Here $\text{NetBuy}_f$ is the difference between taker-buy and taker-sell USD volume on AMMs (not net external capital inflow into the token).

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ address, symbol, priceUsd, marketCapUsd, fdvUsd, liquidityUsd, holders, sourceId, retrievedAt }`. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Token snapshot` key-value metric rows. |
| `data.skillAnalysis.findings[0].tables[1]` | `object` | `Rolling activity windows` rows keyed by `frame`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
