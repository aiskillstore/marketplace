<!-- Generated from src/workflows/skill-wallet-score/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Score: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-wallet-score`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded) | 40 CU (1 wallet per request) | Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet |

## Step-by-step specification

### 1-3 · `pnl30`, `pnl90`, `pnl24`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: All modes; max calls per run: 3 (one per duration: `30d`, `90d`, `24h`)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration` (`30d` | `90d` | `24h`), `pnl_method: pnlMethod` (default `wac`), `position_scope: "duration_only"`.
- **Extracted fields & units**: USD `realized_profit_usd`, `unrealized_usd`, `total_usd`, `cashflow_usd.{total_invested, total_sold}`, and integer `counts.{total_win, total_loss, total_trade, win_rate}`.
- **Missing or failure behavior**: Missing summary fields, $W_{30}+L_{30}=0$, $I_{30} \le 0$, or scope/method mismatch sets `alphaScore: null` with explicit reasons in `findings[0].missing`.

### 4 · `pnl-details`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: Default (omitted with `--skip-positions`); max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration: "30d"` (validated at preflight), `pnl_method: pnlMethod`, `position_scope: "duration_only"`, `limit: 100`.
- **Extracted fields & units**: Up to 100 per-token position rows: `pnl.{realized_profit_usd, unrealized_usd, total_percent}`, `counts.{total_buy, total_sell}`, `cashflow_usd.total_invested`.
- **Missing or failure behavior**: Empty positions or any position row missing required numeric fields causes `alphaScore: null` rather than dropping bad rows silently.

### 5 · `holdings`

- **CLI operation & wire endpoint**: `portfolio.holdings` (`GET /wallet/v2/current-net-worth`)
- **Official Birdeye reference**: [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth)
- **Active mode & max calls**: Default (omitted with `--skip-portfolio`); max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `limit: 100`.
- **Extracted fields & units**: Current net worth and up to 100 token holdings (`observedWeightPct` computed over priced rows on the fetched page).
- **Missing or failure behavior**: Failure marks `data.status = "partial"` without invalidating `alphaScore`.

### 6 · `first-funded`

- **CLI operation & wire endpoint**: `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`)
- **Official Birdeye reference**: [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded)
- **Active mode & max calls**: Default (omitted with `--skip-first-funded`); max calls per run: 1
- **CU reservation**: 40 CU (1 wallet per request) *(upstream: Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet)*
- **Request parameters**: `wallet: address` (single-wallet POST body).
- **Extracted fields & units**: First observed funding source and timestamp (provenance only, not verified wallet creation age).
- **Missing or failure behavior**: Failure or absent funding record leaves `alphaScore` intact.

## Complete derivations and rules

**Scoring model: Four-Component Wallet Alpha and Sustainability Caps (`reference-alpha-v3.2-strict-v1`)**

### 1. Required scope & helper definitions

Let $\operatorname{clamp}(x) = \min(\max(x, 0), 100)$. Scoring requires matched wallet, `pnl_method`, `position_scope = "duration_only"`, $I_{30} > 0$, and $m \ge 1$ valid 30d positions $(R_i, U_i, I_i, \text{pct}_i, b_i, s_i)$:

$$\text{WR}_{30} = \frac{W_{30}}{W_{30} + L_{30}}, \quad R_{\text{prev}} = R_{90} - R_{30}, \quad C = \begin{cases} \dfrac{\max_i \max(0, R_i)}{\sum_i \max(0, R_i)} & \sum_i \max(0, R_i) > 0 \\ 1 & \text{otherwise} \end{cases}, \quad D = 100(1 - C)$$

$$S_{\text{conf}} = \operatorname{clamp}\!\left(\frac{\ln(1 + T_{30})}{\ln 301} \cdot 100\right)$$

### 2. Four component equations and sustainability caps

- **Profitability ($35\%$)** ($E_{30} = \min(R_{30}, R_{30} + U_{30})$):
  $$P = \operatorname{clamp}\!\Biggl(\max\!\left(\operatorname{clamp}\!\left(\frac{E_{30}/\max(I_{30},1) + 0.05}{0.35}\cdot 100\right),\; \mathbb{I}_{R_{30}>0}\operatorname{clamp}\!\left(20\log_{10}\frac{\max(R_{30},1)}{100}\right)\right) \cdot \left(1 - \mathbb{I}_{U_{30}<0 \land R_{30}>0}\min\!\left(1, \frac{|U_{30}|}{R_{30}}\right)\right)\Biggr)$$
- **Consistency ($35\%$)**: $K = 0.20\,\operatorname{clamp}\!\left(\frac{\text{WR}_{30}}{0.60}\cdot 100\right) + 0.40\,S_{\text{trend}} + 0.25\,S_{\text{dist}} + 0.15\,S_{\text{conf}}$
- **Trade Quality ($20\%$)**: $Q = 0.35\,S_{\text{real}} + 0.35\,D + 0.30\,\dfrac{\sum_i \max(I_i, 10^{-9})\,s_i}{\sum_i \max(I_i, 10^{-9})}$
- **Activity ($10\%$)**: $A = \left(0.60\,\operatorname{clamp}\!\left(20\log_{10}\frac{\max(I_{30}, S_{30}, 1)}{1000}\right) + 0.40\,S_{\text{conf}}\right) \cdot \begin{cases} \max\!\left(\sqrt{300/T_{30}},\, 0.70\right) & T_{30} > 300 \\ 1 & T_{30} \le 300 \end{cases}$

$$\alpha_{\text{raw}} = 0.35 P + 0.35 K + 0.20 Q + 0.10 A, \qquad \alpha = \operatorname{round}_2\!\begin{cases} \min(\alpha_{\text{raw}}, 39) & R_{30} \le 0 \\ \min(\alpha_{\text{raw}}, 49) & R_{30} > 0 \land R_{90} \le 0 \\ \min(\alpha_{\text{raw}}, 69) & R_{30} > 0 \land R_{90} > 0 \land R_{\text{prev}} < -100 \\ \alpha_{\text{raw}} & \text{otherwise} \end{cases}$$

See [the extended notes below](#extended-notes-and-edge-cases) for the exact sub-equations of $S_{\text{trend}}$, $S_{\text{dist}}$, $S_{\text{real}}$, and $s_i$.

## Extended notes and edge cases

### Sub-component formulas in `walletAlpha`

1. **90-day vs. 30-day daily trend consistency ($S_{\text{trend}}$)**:
   Let daily realized pace ratio be $\rho = \dfrac{R_{30} / 30}{R_{\text{prev}} / 60}$ when $R_{30} > 0 \land R_{\text{prev}} > 0$:
   $$S_{\text{trend}} = \begin{cases} 50 & |R_{30}| \le 100 \land |R_{\text{prev}}| \le 100 \\ 70 + 30 \min(\rho,\, 1/\rho) & R_{30} > 0 \land R_{\text{prev}} > 0 \\ 85 & R_{30} > 0 \land |R_{\text{prev}}| \le 100 \\ 35 & R_{30} > 0 \land R_{\text{prev}} < -100 \\ 15 & R_{30} \le 0 \land R_{\text{prev}} > 0 \\ 0 & R_{30} \le 0 \land R_{\text{prev}} \le 0 \end{cases}$$

2. **Closed-position win breadth and diversification ($S_{\text{dist}}$)**:
   Define closed positions $\mathcal{C} = \{i : b_i > 0 \land s_i > 0\}$ and profitable closed subset $\mathcal{C}_{+} = \{i \in \mathcal{C} : R_i > 0\}$:
   $$S_{\text{dist}} = \begin{cases} 0 & |\mathcal{C}| = 0 \\ \operatorname{clamp}\!\left(0.60\,\operatorname{clamp}\!\left(\frac{|\mathcal{C}_{+}| / |\mathcal{C}|}{0.60}\cdot 100\right) + 0.40\,D\right) & |\mathcal{C}| > 0 \end{cases}$$

3. **Realized-vs-unrealized profit ratio ($S_{\text{real}}$) and invested-weighted position quality ($s_i$)**:
   $$S_{\text{real}} = \begin{cases} \dfrac{100\,\max(R_{30}, 0)}{\max(R_{30}, 0) + \max(U_{30}, 0)} & \max(R_{30}, 0) + \max(U_{30}, 0) > 0 \\[8pt] 0 & \text{otherwise} \end{cases}$$
   $$s_i = \begin{cases} \operatorname{clamp}\!\left(\dfrac{R_i}{|U_i|}\cdot 100\right) & R_i > 0 \land U_i < 0 \\[6pt] 100 & R_i > 0 \land U_i \ge 0 \\[6pt] \operatorname{clamp}\!\bigl(50(1 - |\min(\text{pct}_i, 0)|),\, 0,\, 50\bigr) & R_i \le 0 \end{cases}$$

Notice why the sample wallet `FtFt...kJPQ` in `SKILL.md` shows `profitability = 0` despite positive realized PnL: when open unrealized losses $|U_{30}| \ge R_{30}$, the unrealized-drag factor $1 - \min(1, |U_{30}| / R_{30})$ drives $P$ to $0$.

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
| `data.skillAnalysis.findings[0].alphaScore` | `number \| null` | Clamped and sustainability-capped `0-100` Alpha score rounded to 2 decimal places (`null` when required inputs are incomplete). |
| `data.skillAnalysis.findings[0].components` | `object \| null` | `{ profitability, consistency, quality, activity }`, each rounded to 2 decimal places on `0..100`. |
| `data.skillAnalysis.findings[0].observedPositions` | `integer` | Count of 30d position rows inspected from `portfolio.pnl-details` (`0..100`). |
| `data.metrics[]` | `array` | Normalized `24h`, `30d`, and `90d` PnL summary rows plus priced-page portfolio weights. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
