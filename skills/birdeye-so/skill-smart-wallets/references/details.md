<!-- Generated from src/workflows/skill-smart-wallets/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Wallets: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-smart-wallets`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `market.smart-money` | `GET /smart-money/v1/token/list` | [Smart Money - Token List](https://data.birdeye.so/docs/data-api/smart-money/get-smart-money-v1-token-list) | 20 CU fixed | Fixed: 20 CU |
| `token.top-traders` | `GET /defi/v2/tokens/top_traders` | [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `smart-tokens`

- **CLI operation & wire endpoint**: `market.smart-money` (`GET /smart-money/v1/token/list`)
- **Official Birdeye reference**: [Smart Money - Token List](https://data.birdeye.so/docs/data-api/smart-money/get-smart-money-v1-token-list)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 20 CU fixed *(upstream: Fixed: 20 CU)*
- **Request parameters**: `interval: "1d"`, `trader_style: "all"`, `sort_by: "smart_traders_no"`, `sort_type: "desc"`, `limit: min(20, scanLimit)`.
- **Extracted fields & units**: Array of smart-money tokens (accepts raw array or `{ data: [...] }` envelope). First `limit` Solana mints feed Step 2.
- **Missing or failure behavior**: Empty or failed response halts dependent fan-out steps with `No eligible subjects in the fetched source pages`.

### 2 · `traders`

- **CLI operation & wire endpoint**: `token.top-traders` (`GET /defi/v2/tokens/top_traders`)
- **Official Birdeye reference**: [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders)
- **Active mode & max calls**: All modes; max calls per run: `limit` (1..5, default 3)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `address` (each selected smart-money token), `time_frame: "30d"`, `sort_by: "realized_pnl"`, `sort_type: "desc"`, `limit: 10`.
- **Extracted fields & units**: `owner` wallet address, token-specific `realizedPnl` / `unrealizedPnl` / `volumeUsd`. Populates `findings[0]` (`kind: "wallet-discovery"`).
- **Missing or failure behavior**: Partial failure on one token still deduplicates wallets from successful token pages and sets `meta.coverage = "partial"`.

### 3 · `pnl`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: `standard` & `deep`; max calls per run: `limit` (1..5)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet`, `duration: "30d"`, `pnl_method: pnlMethod` (`wac` | `net_cash`), `position_scope: "duration_only"`.
- **Extracted fields & units**: `summary.pnl.realized_profit_usd`, `unrealized_usd`, `counts.{total_trade, total_win, total_loss}`, `unique_tokens`.
- **Missing or failure behavior**: Per-wallet failure records in `data.missing` without dropping other wallets.

### 4 · `holdings`

- **CLI operation & wire endpoint**: `portfolio.holdings` (`GET /wallet/v2/current-net-worth`)
- **Official Birdeye reference**: [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth)
- **Active mode & max calls**: `deep`; max calls per run: `limit` (1..5)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet`, `limit: 100`, `sort_type: "desc"`.
- **Extracted fields & units**: Current token balances and USD values (low-liquidity tokens excluded upstream).
- **Missing or failure behavior**: Recorded in `data.missing` on error.

### 5 · `pnl-details`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: `deep`; max calls per run: `limit` (1..5)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet`, `duration` (default `30d`), `pnl_method`, `position_scope: "duration_only"`, `limit: 100`.
- **Extracted fields & units**: `tokens[]` per-position realized/unrealized PnL and cashflows.
- **Missing or failure behavior**: Recorded in `data.missing` on error.

## Complete derivations and rules

**Decision rules: Ordered Two-Stage Selection and Deduplication**

Wallet discovery applies deterministic bounded fan-out without summing incompatible PnL scopes:

1. **Token selection**: from up to $\min(\texttt{scanLimit}, 20)$ rows of `/smart-money/v1/token/list` (`1d`), take the first $k = \texttt{limit}$ unique valid Solana mints in provider order.
2. **Wallet deduplication**: iterate through the fetched `30d` `top_traders` pages in token order, extract wallet key $w = \texttt{owner} \ ?? \ \texttt{wallet\_address}$, record every seed token $t$ where $w$ appeared, and shortlist the first $m = \min(|\mathcal{W}_{\text{unique}}|, k)$ unique wallets:
   $$\mathcal{S}_{\text{wallets}} = \operatorname{take}_k\!\Bigl(\operatorname{dedup}_{\text{order}}\{w \in \text{traders}(t_1) \Vert \dots \Vert \text{traders}(t_k)\}\Bigr)$$
3. **Scope isolation**: token-scoped trader PnL $\Pi_{w,t}$ is never summed across $t \in \{t_1, \dots, t_k\}$; wallet-wide 30d PnL comes exclusively from Step 3 `portfolio.pnl-summary` (`standard` / `deep`).

## Extended notes and edge cases

### Cost scaling formula

For enrichment cap $k = \texttt{limit} \in \{1, 2, 3, 4, 5\}$:

$$\text{CU}_{\text{planned}}(k, \text{depth}) = \begin{cases} 20 + 30k & \text{if } \text{depth} = \texttt{fast} \\ 20 + 60k & \text{if } \text{depth} = \texttt{standard} \\ 20 + 120k & \text{if } \text{depth} = \texttt{deep} \end{cases}$$

If Step 1 returns $k_1 < k$ valid tokens or Step 2 yields $m < k$ unique wallets, actual requests and reserved CU scale down to $20 + 30k_1 + c_{\text{wallet}} \cdot m$.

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
| `data.skillAnalysis.findings[0]` | `object` | `{ kind: "wallet-discovery", wallets: [{ wallet, tokens, sourceIds }], observedWallets, basis }`. |
| `data.selections[]` | `array` | Audit trail of token selection (`from: ["smart-tokens"]`) and wallet selection (`from: ["traders"]`). |
| `data.sources[]` | `array` | Raw payloads for `market.smart-money`, `token.top-traders`, and optional `portfolio.*` calls. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
