<!-- Generated from src/workflows/skill-top-holder-analysis/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Top Holder Analysis: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-top-holder-analysis`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.holder-distribution` | `GET /holder/v1/distribution` | [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution) | 30 CU fixed | Fixed: 30 CU |
| `token.holder-profile` | `GET /token/v1/holder-profile` | [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `distribution`

- **CLI operation & wire endpoint**: `token.holder-distribution` (`GET /holder/v1/distribution`)
- **Official Birdeye reference**: [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution)
- **Active mode & max calls**: `core` & `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `mode: "top"`, `address_type: "wallet"`, `top_n: topN` (`10..50`, default `50`), `include_list: true`, `limit: topN`, `offset: 0`.
- **Extracted fields & units**: `holders[].holding` (exact string preserved via `BigNumber`), `holders[].percent_of_supply` (`0..100%`), `summary.percent_of_supply` (`segmentSupplyPct`).
- **Missing or failure behavior**: If fewer than 10 valid unique wallets return, `top10SupplyPct` stays `null` and `top-10 wallet concentration unavailable` is added to `missing`.

### 2 · `profile`

- **CLI operation & wire endpoint**: `token.holder-profile` (`GET /token/v1/holder-profile`)
- **Official Birdeye reference**: [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile)
- **Active mode & max calls**: `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `interval: "1h"`.
- **Extracted fields & units**: `tags[]`: `{ tag, holder_count, percent_of_supply (0..100%) }`.
- **Missing or failure behavior**: Failure marks `status: "partial"` while retaining Step 1's wallet table.

## Complete derivations and rules

**Decision rules: Top-Wallet Concentration Validity and Non-Overlapping Cohorts**

### Concentration validation rule

Let returned rows be $(w_1, p_1), \dots, (w_m, p_m)$ where $p_i = \texttt{percent\_of\_supply}_i \in [0, 100]$ (already in percentage units; never multiply by 100). Define validity indicator:

$$\text{validTop} \iff (\texttt{mode} = \texttt{top}) \land (\texttt{address\_type} = \texttt{wallet}) \land (\texttt{offset} = 0) \land (|\{w_1, \dots, w_m\}| = m)$$

$$\text{top1SupplyPct} = \begin{cases} p_1 & \text{if } \text{validTop} \land m \ge 1 \\ \text{null} & \text{otherwise} \end{cases}, \qquad \text{top10SupplyPct} = \begin{cases} \sum_{i=1}^{10} p_i & \text{if } \text{validTop} \land m \ge 10 \land \sum_{i=1}^{10} p_i \le 100 \\ \text{null} & \text{otherwise} \end{cases}$$

Note that `summary.segmentSupplyPct` covers the entire requested `top_n` segment (for example top 50 wallets when `--top-n 50`), which is distinct from `top10SupplyPct`.

## Extended notes and edge cases

### Wallet basis vs. token-account basis

- `token.holder-distribution` (`address_type = "wallet"`) aggregates SPL token accounts owned by the same wallet pubkey and expresses `percent_of_supply` against the provider's total supply denominator.
- `token.security.top10HolderPercent` measures individual SPL token accounts (and arrives as a `0..1` fraction). Never mix or subtract the two numbers without labeling their distinct denominators and grouping modes.
- Never divide `holding` by a total supply fetched from another endpoint at a different timestamp or Token-2022 UI-scale mode.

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ basis, segmentSupplyPct, observedWallets, top1SupplyPct, top10SupplyPct }`. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Holder wallets · fetched page` (`rank`, `wallet`, `holding`, `supplyPct`). |
| `data.skillAnalysis.findings[0].tables[1]` | `object` (optional) | `Holder cohorts · can overlap` (`tag`, `holder_count`, `percent_of_supply`) in `--depth full`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
