<!-- Generated from src/workflows/skill-wallet-style/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Style: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-wallet-style`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded) | 40 CU (1 wallet per request) | Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet |
| `portfolio.transactions` | `GET /v1/wallet/tx_list` | [Wallet - Transaction History (Beta)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-v1-wallet-tx-list) | 50 CU fixed | Fixed: 50 CU |

## Step-by-step specification

### 1 · `pnl`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration` (`7d` | `30d`), `pnl_method` (`wac` | `net_cash`), `position_scope: "duration_only"`.
- **Extracted fields & units**: USD `realized_profit_usd`, `cashflow_usd.total_invested`, `counts.{total_trade, total_win, total_loss, win_rate}`.
- **Missing or failure behavior**: $I \le 0$ or missing summary metrics yields `style: null` with reason in `missing`.

### 2 · `pnl-details`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: Default (omitted with `--skip-positions`); max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, matching `duration`, `pnl_method`, `position_scope: "duration_only"`, `limit: 100`.
- **Extracted fields & units**: Up to 100 positions; reads `pnl.realized_profit_percent` (decimal ratio, `-0.5` = `-50%`).
- **Missing or failure behavior**: Empty page or any null `realized_profit_percent` yields `style: null` (`Position loss percentages incomplete`).

### 3 · `first-funded`

- **CLI operation & wire endpoint**: `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`)
- **Official Birdeye reference**: [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded)
- **Active mode & max calls**: Default (omitted with `--skip-first-funded`); max calls per run: 1
- **CU reservation**: 40 CU (1 wallet per request) *(upstream: Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet)*
- **Request parameters**: `wallet: address`.
- **Extracted fields & units**: First observed funding source and timestamp.
- **Missing or failure behavior**: Does not block style classification.

### 4 · `transactions`

- **CLI operation & wire endpoint**: `portfolio.transactions` (`GET /v1/wallet/tx_list`)
- **Official Birdeye reference**: [Wallet - Transaction History (Beta)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-v1-wallet-tx-list)
- **Active mode & max calls**: Default (omitted with `--skip-transactions`); max calls per run: 1
- **CU reservation**: 50 CU fixed *(upstream: Fixed: 50 CU)*
- **Request parameters**: `wallet: address`, `limit: 100`.
- **Extracted fields & units**: Up to 100 recent transactions from `/v1/wallet/tx_list` (Beta).
- **Missing or failure behavior**: Does not block style classification.

## Complete derivations and rules

**Decision rules: 4x5 Trade-Frequency by Realized-PnL Classification (`reference-style-corrected-v1`)**

### 1. Derived metrics ($d \in \{7, 30\}$ days, $m \in [1, 100]$ fetched positions)

Requires matched wallet, `pnl_method`, `duration`, `position_scope = "duration_only"`, $I > 0$, $m \ge 1$, and non-null `realized_profit_percent` ($\text{rpct}_i$, expressed on a ratio scale where $-0.5 = -50\%$):

$$\text{dailyTrades} = \frac{T}{d}, \qquad \text{roi} = \frac{R}{I}, \qquad \text{lossShare} = \frac{\left|\{i \in \{1,\dots,m\} : \text{rpct}_i < -0.5\}\right|}{m}$$

### 2. Frequency tier and first-match PnL tier

$$\text{frequency} = \begin{cases} \texttt{Rare} & \text{dailyTrades} < 1 \\ \texttt{Regular} & 1 \le \text{dailyTrades} < 10 \\ \texttt{Frequent} & 10 \le \text{dailyTrades} \le 50 \\ \texttt{Machine} & \text{dailyTrades} > 50 \end{cases}$$

Evaluated in strict top-down order:

| Order | `pnl` tier | First-match condition |
| ---: | --- | --- |
| 1 | `Strong profit` | $\text{roi} > 0.50 \;\land\; m \ge 5 \;\land\; (\text{WR} \ge 0.50 \lor \text{lossShare} < 0.15)$ |
| 2 | `Net profit` | $\text{roi} > 0.10$ |
| 3 | `Heavy loss` | $\text{lossShare} \ge 0.40 \;\land\; R < 0$ |
| 4 | `Break-even` | $|\text{roi}| \le 0.10$ |
| 5 | `Net loss` | $R < 0$ |
| 6 | `Break-even` | Fallback |

Output string: $\texttt{style} = \text{frequency} \;\Vert\; \text{" · "} \;\Vert\; \text{pnl}$.

## Extended notes and edge cases

### Edge-case ordering note: `Heavy loss` vs. `Break-even`

Because Rule 3 (`Heavy loss`: $\text{lossShare} \ge 0.40 \land R < 0$) runs **before** Rule 4 (`Break-even`: $|\text{roi}| \le 0.10$), a wallet whose aggregate dollar loss is modest (say $\text{roi} = -4\%$, $R < 0$) because one big winner offset dozens of rugged micro-cap bets ($\ge 40\%$ of positions losing more than $50\%$) is intentionally classified as `Heavy loss` rather than `Break-even`.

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
| `data.skillAnalysis.findings[0].style` | `string \| null` | Combined `<Frequency> · <PnL>` label (for example `"Machine · Break-even"`), or `null` if required inputs are incomplete. |
| `data.skillAnalysis.findings[0].frequency` / `.pnl` | `string \| null` | Individual frequency tier (`Rare` \| `Regular` \| `Frequent` \| `Machine`) and PnL tier (`Strong profit` \| `Net profit` \| `Break-even` \| `Net loss` \| `Heavy loss`). |
| `data.skillAnalysis.findings[0].dailyTrades` / `.roi` / `.lossShare` | `number \| null` | Trades per day (`T / d`), realized return ratio (`R / I`), and fraction of fetched positions (`0..1`) with `realized_profit_percent < -0.5`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
