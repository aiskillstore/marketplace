---
name: skill-wallet-score
description: "Score any Solana wallet 0-100 on profitability (35%), consistency (35%), trade quality (20%) and activity (10%) across matched 30d and 90d PnL windows, with sustainability caps."
---

<!-- Generated from src/workflows/skill-wallet-score/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Score

Fetches matched 30-day and 90-day duration_only PnL summaries, 24-hour PnL context, up to 100 30-day position details, and optional holdings and first-funding provenance to compute a 0-100 four-component Wallet Alpha score with strict sustainability caps.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-wallet-score`
- **Supported chains**: `solana`

## Concept and core capabilities

Evaluate whether a Solana wallet's recent gains reflect repeatable trading quality rather than a single lucky lottery ticket or unrealized bagholding. The scorer (`reference-alpha-v3.2-strict-v1`) blends Profitability (35%), Consistency (35%), Trade Quality (20%), and Activity (10%) across matched `30d` and `90d` `duration_only` PnL windows plus up to 100 `30d` positions under the same accounting method (`wac` or `net_cash`), then applies sustainability caps when 30d PnL is non-positive (`<= 39`), 90d PnL is non-positive (`<= 49`), or the prior 60 days lost more than $100 (`<= 69`). Missing or mismatched required inputs keep `alphaScore: null` rather than zero-filling. Passing `--skip-portfolio --skip-first-funded` trims cost from 190 CU down to 120 CU while preserving the full alpha calculation.

### Core capabilities

- Compute a 0-100 Wallet Alpha score (v3.2) from Profitability (35%), Consistency (35%), Quality (20%) and Activity (10%)
- Enforce matching wallet, accounting method (wac or net_cash) and duration_only 30d/90d PnL scopes
- Apply strict sustainability caps when 30d realized PnL <= 0 (cap 39), 90d <= 0 (cap 49), or prior 60d lost > $100 (cap 69)
- Return alphaScore = null instead of zero-filling when required PnL or position inputs are missing
- Allow --skip-portfolio and --skip-first-funded to save 70 CU without affecting the alpha calculation

## When to use and not for

### Use when

- "Score Solana wallet <WALLET_ADDRESS> from 0 to 100 and show the component breakdown."
- "Is <WALLET_ADDRESS> a consistent trader worth watching, or did one lucky trade carry its 30d PnL?"
- "Estimate the CU to compute Wallet Score on <WALLET_ADDRESS> without holdings or first-funding checks."
- "Compare <WALLET_ADDRESS>'s 30d profitability against its 90d sustainability."

### Disambiguation

If the user supplies multiple wallet addresses and asks 'which wallet scores highest?', ask: 'Should I run relative side-by-side ranking across the list (`skill-smart-money-leaderboard`, 90 CU/wallet) or compute standalone 0-100 Alpha scores (`skill-wallet-score`, 120-190 CU/wallet)?'

### Not for

- Ranking 2 to 10 candidate wallets side by side in one call plan: use `skill-smart-money-leaderboard`.
- Classifying trade frequency and loss-share tier over a 7d window: use `skill-wallet-style`.
- Comparing 5 separate PnL windows (24h, 7d, 30d, 90d, all-time) with recent transaction history: use `skill-wallet-analysis`.
- Discovering candidate smart-money wallets across the market without an address: use `skill-smart-wallets`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-wallet-score --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana wallet address |
| `--duration` | No | `30d` | 30d |
| `--pnl-method` | No | `wac` | wac \| net_cash |
| `--skip-positions` | No | `false` | Flag |
| `--skip-portfolio` | No | `false` | Flag |
| `--skip-first-funded` | No | `false` | Flag |
| `--step-overrides` | No | `{}` | JSON object keyed by step ID; parameters validated by each endpoint |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `pnl30` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `duration=30d`, `--pnl-method` (`wac` \| `net_cash`), `position_scope=duration_only` | $R_{30}$, $U_{30}$, $I_{30}$, $S_{30}$, $W_{30}$, $L_{30}$, $T_{30}$ | All 4 Alpha components & 30d sustainability cap | Required for Alpha | 30 |
| 2 · `pnl90` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `duration=90d`, `--pnl-method`, `position_scope=duration_only` | $R_{90}$ -> prior 60-day realized PnL $R_{\text{prev}} = R_{90} - R_{30}$ | Consistency trend score $S_{\text{trend}}$ & 90d/prior-60d caps | Required for Alpha | 30 |
| 3 · `pnl24` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `duration=24h`, `--pnl-method`, `position_scope=duration_only` | 24h realized/unrealized PnL and trade count (context only; never enters Alpha formula) | `data.metrics` recent-day context | All modes | 30 |
| 4 · `pnl-details` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | `--address`, `duration=30d`, `--pnl-method`, `position_scope=duration_only`, `limit=100` | Up to 100 token positions ($R_i, U_i, I_i, \text{pct}_i, \text{buy}_i, \text{sell}_i$) -> diversification $D$ and position quality | Consistency $S_{\text{dist}}$ & Trade Quality $Q$ | Required for Alpha (skipped by `--skip-positions`, setting score `null`) | 30 |
| 5 · `holdings` | `portfolio.holdings` (`GET /wallet/v2/current-net-worth`) | `--address`, `limit=100` | Current net worth and up to 100 held token balances/weights | `data.metrics` portfolio context | Default (omitted by `--skip-portfolio`) | 30 |
| 6 · `first-funded` | `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`) | `--address` | First funding transaction, funder address, and timestamp (provenance only) | `data.sources` provenance context | Default (omitted by `--skip-first-funded`) | 40 |

- **Total CU by mode**: Default: 190 CU (6 calls). Alpha-only (`--skip-portfolio --skip-first-funded`): 120 CU (4 calls). Skipping positions (`--skip-positions`) saves 30 CU but makes `alphaScore` unavailable (`null`).
- **Stop rule**: Default runs all 6 steps (190 CU). Passing `--skip-portfolio --skip-first-funded` stops after the 4 PnL/position steps (120 CU) while keeping the full Alpha score intact.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (full context) | 6 | 190 CU | 0-100 Alpha score + 24h/30d/90d PnL + 100 positions + current holdings + first-funding provenance. |
| Alpha-only (`--skip-portfolio --skip-first-funded`) | 4 | 120 CU | Identical 0-100 Alpha score and 4-component breakdown without holdings or funding provenance (saves 70 CU). |

### Mode by step matrix

| Step | Default (190 CU) | `--skip-portfolio --skip-first-funded` (120 CU) | `--skip-positions` (160 CU) | Consequence when skipped |
| --- | :---: | :---: | :---: | --- |
| 1-3 · `pnl30`, `pnl90`, `pnl24` (`portfolio.pnl-summary`) | ✅ | ✅ | ✅ | Always run (90 CU combined); editing `pnl30`/`pnl90` durations via overrides invalidates Alpha. |
| 4 · `pnl-details` (`portfolio.pnl-details`) | ✅ | ✅ | - | `alphaScore` and `components` become `null` (`Position details unavailable`). |
| 5 · `holdings` (`portfolio.holdings`) | ✅ | - | ✅ | Current net-worth and token holdings snapshot omitted; Alpha score is unaffected. |
| 6 · `first-funded` (`portfolio.first-funded`) | ✅ | - | ✅ | Funding provenance omitted; Alpha score is unaffected. |

### Cost and budget

When evaluating multiple wallets under a tight CU budget, pass `--skip-portfolio --skip-first-funded` to drop cost by ~37% (190 CU -> 120 CU per wallet) with zero change to `alphaScore` or `components`.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-wallet-score --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-wallet-score --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-wallet-score --help` from any directory to inspect all flags.

## Conclusion logic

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

See [references/details.md](references/details.md) for the exact sub-equations of $S_{\text{trend}}$, $S_{\text{dist}}$, $S_{\text{real}}$, and $s_i$.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `alphaScore` (`0-100` or `null`), `formulaVersion` (`reference-alpha-v3.2-strict-v1`), `observedPositions`, and the 4 `components` (`profitability`, `consistency`, `quality`, `activity`) from `data.skillAnalysis.findings[0]`.
- Report the supporting 24h, 30d, and 90d PnL summaries (`realizedPnlUsd`, `unrealizedPnlUsd`, `winRate`, `trades`, `pnlMethod`) from `data.metrics`, noting if a sustainability cap (`39`, `49`, or `69`) or unrealized-loss penalty compressed the score.
- Include current holdings and first-funding provenance when fetched (or state if skipped via `--skip-portfolio` / `--skip-first-funded`).
- Disclose any `missing` items, the 100-position page boundary, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Alpha verdict**: wallet address, accounting method (`wac` / `net_cash`), `alphaScore / 100` (or `unavailable` + reason), `observedPositions`, and whether any sustainability cap applied.
2. **Component breakdown table**: `Profitability (35%)`, `Consistency (35%)`, `Quality (20%)`, `Activity (10%)`.
3. **PnL window context**: separate rows for `24h`, `30d`, and `90d` realized/unrealized PnL, win rate, and trade count.
4. **Portfolio & provenance** *(omit skipped sections)*: top current holdings and first-funding transaction provenance.
5. **Coverage and CU footer**: 100-row sample reminder, `missing` items, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-wallet-score --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
wallet FtFt...kJPQ · Wallet Score
Alpha score 52.8 / 100 from 100 positions
profitability   consistency   quality   activity
     0             91            70         70
```

**How to read this output**: Wallet FtFt...kJPQ scored 52.8 / 100 across 100 positions: Consistency (91), Quality (70), and Activity (70) were high, but Profitability scored 0 because open unrealized losses wiped out its 30-day realized profit (`|U_30| >= R_30`). Reading the 4 components prevents mistaking high win-rate bot churn with heavy open bags for clean copy-trade alpha.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Keep `--duration 30d` (the default); passing any other `--duration` fails preflight validation because Alpha requires a 30d position scope.
- Never edit `pnl30`, `pnl90`, or `pnl-details` durations via `--step-overrides`; mismatched scopes force `alphaScore: null`.

### What this result does not prove

- A high `alphaScore` does not guarantee positive future copy-trading returns; copy-traders suffer execution delay, slippage, and MEV sandwich drag.
- First-funding provenance does not prove true wallet age or owner identity (fresh wallets are routinely funded from mixers or CEX hot wallets).
- Scoring up to 100 positions does not capture tail losses on older or unindexed tokens beyond the first page.
- Inbound token transfers or airdrops sold on DEXs can distort cost basis under both `wac` and `net_cash`.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Scored on fixed 30d and 90d PnL windows only
- Reads up to 100 positions, not the full portfolio
- Not a forecast of copy-trading returns

### Execution notes

- Alpha requires matching 30d/90d duration-only PnL and a 30d position page using the same accounting method. Other duration inputs are rejected; incompatible overrides or skipped/missing positions make the score unavailable.
- Positions and holdings are one page of up to 100 each by default, not the full portfolio. The 24h summary is additional context, not a replacement for the required scoring windows.
- First funding is provenance, not proven wallet age. The alpha score is a research heuristic, not expected copy-trading ROI; provider history can be incomplete.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Wallet Score alpha requires a 30d position scope`): omit `--duration` or set `--duration 30d` (use `skill-wallet-style` or `skill-wallet-analysis` for `7d`).
- Partial result (`alphaScore: null` with `No duration_only investments` or `Position details contain missing required fields`): wallet had zero 30d buys or incomplete upstream PnL indexing.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-wallet-style` | Classify how frequently the wallet trades (`Rare` to `Machine`) and its `-50%` heavy-loss position share over `7d` or `30d`. |
| `skill-smart-money-leaderboard` | Rank 2 to 10 candidate wallets against one another at 90 CU per wallet. |
| `skill-smart-money-profile` | Inspect the wallet's recent DEX swaps and 30-day daily net-worth trajectory. |

### References

| File | When to read |
| --- | --- |
| [references/details.md](references/details.md) | Read when verifying official Birdeye endpoint contracts, exact mathematical derivations, edge-case rules, or JSON output paths. |
| [references/preflight.md](references/preflight.md) | Read when setting up credentials, estimating CU, enforcing `--max-cu`, or sharing a multi-command `workflow create` budget. |
| [references/presentation.md](references/presentation.md) | Read when formatting percentages, missing/unknown fields, overlapping windows, or pagination disclosures. |
| [references/errors.md](references/errors.md) | Read when handling exit code `5` (`partial`), `CU_BUDGET_EXCEEDED`, `RATE_LIMIT`, or upstream HTTP errors. |
| [references/glossary.md](references/glossary.md) | Read when clarifying Birdeye terms (CU, BDS plan tiers, x402, cohort labels, authorities, and FDV). |

## API calls, cost and plan

<!-- Generated by scripts/sync.mjs from `birdeye-cli case --estimate-cu`; do not edit. -->

With default options and a sample input (`--address eJpBLoF3bgXpzjxqJRAvMchjEo4EqdAmiQh3ASmEtZT`) this skill makes **6 requests** for an estimated **190 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 2 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 3 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 4 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |
| 5 | `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | 30 | Standard |
| 6 | `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | 40 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
