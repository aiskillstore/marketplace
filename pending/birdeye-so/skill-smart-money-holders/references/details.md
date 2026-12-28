<!-- Generated from src/workflows/skill-smart-money-holders/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Holder Analysis: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-smart-money-holders`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.holder-profile` | `GET /token/v1/holder-profile` | [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile) | 30 CU fixed | Fixed: 30 CU |
| `token.holder-positions` | `GET /token/v1/holder-positions` | [Token - Holder Positions](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-positions) | 30 CU fixed | Fixed: 30 CU |
| `token.tags-tracker` | `GET /token/v1/wallet-tags-tracker` | [Token - Wallet Tags Tracker](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker) | 30 CU fixed | Fixed: 30 CU |
| `token.tags-tracker-details` | `GET /token/v1/wallet-tags-tracker/details` | [Token - Wallet Tags Tracker Details](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker-details) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `profile`

- **CLI operation & wire endpoint**: `token.holder-profile` (`GET /token/v1/holder-profile`)
- **Official Birdeye reference**: [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile)
- **Active mode & max calls**: `core` & `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `interval: "1h"`.
- **Extracted fields & units**: Extracts `tags[]` entry with `tag === "smart_trader"`: `holder_count` (integer) and `percent_of_supply` (`0..100%`).
- **Missing or failure behavior**: Missing `smart_trader` tag sets `cohortHolders` / `cohortSupplyPct` to `null` and appends to `missing`.

### 2 · `positions`

- **CLI operation & wire endpoint**: `token.holder-positions` (`GET /token/v1/holder-positions`)
- **Official Birdeye reference**: [Token - Holder Positions](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-positions)
- **Active mode & max calls**: `core` & `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `labels: ["smart_trader"]`, `include_zero_balance: includeExited` (default `false`), `limit: scanLimit` (1..50, default 20; CLI usage example passes `--scan-limit 10`).
- **Extracted fields & units**: Exact `holdingTokens` decimal string, `supplyPct` (`0..100%`), signed `positionPnlUsd`, `lifetimeBuyUsd`, `lifetimeSellUsd`, `firstTradeAt`.
- **Missing or failure behavior**: Verifies `labels` is scoped exclusively to `["smart_trader"]`; `has_more === true` appends pagination truncation notice.

### 3 · `timeline`

- **CLI operation & wire endpoint**: `token.tags-tracker` (`GET /token/v1/wallet-tags-tracker`)
- **Official Birdeye reference**: [Token - Wallet Tags Tracker](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker)
- **Active mode & max calls**: `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `tags: ["smart_trader"]`, `time_from: from`, `time_to: to`, `time_frame: trackerFrame` (default `1h`), `include_tag_combinations: false`.
- **Extracted fields & units**: `groups.tags.smart_trader[]` deduplicated by `unix_time` within `[from, to]`; exact `BigNumber` `buyUsd`, `sellUsd`, `netFlowUsd`.
- **Missing or failure behavior**: Duplicate timestamps or `has_more === true` are recorded in `missing`.

### 4 · `timeline-wallets`

- **CLI operation & wire endpoint**: `token.tags-tracker-details` (`GET /token/v1/wallet-tags-tracker/details`)
- **Official Birdeye reference**: [Token - Wallet Tags Tracker Details](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker-details)
- **Active mode & max calls**: `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `tags: ["smart_trader"]`, `time_from: from`, `time_to: to`, `time_frame: trackerFrame`, `limit_wallet: scanLimit`, `limit_bucket: 100`.
- **Extracted fields & units**: Deduplicated `(time, wallet)` rows carrying `"smart_trader"` in `w.tags`, plus `observedUniqueWallets`.
- **Missing or failure behavior**: Detail rows are bucket aggregates (`buyWalletTransactions`, `sellWalletTransactions`), never individual tx hashes.

## Complete derivations and rules

**Decision rules: Snapshot-vs-Timeline Scope Isolation and Cohort Net-Flow Dominance**

### 1. Current holder filter and lifetime-vs-window separation

In Step 2 (`positions`), let $h_w = \texttt{hold\_amount}_w$. When `--include-exited` is `false` (default), only rows with known $h_w > 0$ are kept; rows with $h_w = \text{null}$ are excluded and flagged in `missing`. In `positions`, `lifetimeBuyUsd` and `lifetimeSellUsd` span the wallet's **entire history** on this token, whereas `timeline` (`--depth full`) sums strictly over deduplicated buckets $t \in [t_{\text{from}}, t_{\text{to}}]$:

$$B = \sum_{t \in \mathcal{T}} \text{buyUsd}_t, \qquad S = \sum_{t \in \mathcal{T}} \text{sellUsd}_t, \qquad \text{Net} = B - S$$

### 2. Net-flow dominance classification ($\theta = 0$ USD default on smart-money holders)

$$\text{observedSignal} = \begin{cases} \texttt{unknown} & \text{Net} = \text{null (missing or improperly scoped timeline)} \\ \texttt{no-observed-activity} & B = 0 \land S = 0 \\ \texttt{buy-dominant} & \text{Net} > \theta \\ \texttt{sell-dominant} & \text{Net} < -\theta \\ \texttt{balanced} & |\text{Net}| \le \theta \end{cases}$$

## Extended notes and edge cases

### Why `include_tag_combinations: false` is enforced

Birdeye's `/token/v1/wallet-tags-tracker` can optionally emit intersection groups (such as `smart_trader+whales` or `smart_trader+kol`). Setting `include_tag_combinations: false` ensures `groups.tags.smart_trader` represents the full standalone `smart_trader` cohort without double-counting or splitting flow across tag combinations.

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ cohort: "smart_trader", cohortHolders, cohortSupplyPct, observedPositions, includeExited }` plus timeline keys (`buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal`, `observedUniqueWallets`) in `full` depth. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Smart-trader positions · current holdings and lifetime activity` (`wallet`, `holdingTokens`, `supplyPct`, `positionPnlUsd`, `lifetimeBuyUsd`, `lifetimeSellUsd`). |
| `data.skillAnalysis.findings[0].tables[1..2]` | `array` (optional) | `Observed cohort activity buckets` and `Sampled wallet activity · per bucket` when `--depth full` is active. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
