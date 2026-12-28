---
name: skill-wallet-style
description: "Classify a Solana wallet's trading style on a 4x5 trade-frequency by realized-PnL matrix over 7d or 30d, reporting daily trade pace, realized ROI, win rate and heavy-loss position share."
---

<!-- Generated from src/workflows/skill-wallet-style/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Style

Combines a 7-day or 30-day duration_only PnL summary with matching per-token position details (plus optional first-funding and transaction pages) to classify a Solana wallet onto a 4x5 trade-frequency by PnL-outcome grid.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-wallet-style`
- **Supported chains**: `solana`

## Concept and core capabilities

Tell an automated HFT/MEV bot apart from a low-frequency swing trader before following or segmenting a Solana wallet. Over `--duration 30d` (default) or `7d`, the classifier (`reference-style-corrected-v1`) computes daily trade pace (`trades / days`) to assign one of 4 frequency tiers (`Rare`, `Regular`, `Frequent`, `Machine`) and evaluates realized ROI (`realized_profit_usd / total_invested`), win rate, and the share of fetched positions losing more than 50% (`realized_profit_percent < -0.5`) to assign one of 5 PnL tiers (`Strong profit`, `Net profit`, `Break-even`, `Net loss`, `Heavy loss`). Optional first-funding (40 CU) and transaction history (50 CU) can be skipped via `--skip-first-funded --skip-transactions`, cutting cost from 150 CU to 60 CU without affecting the style label.

### Core capabilities

- Pair a 4-tier trade-frequency label (Rare, Regular, Frequent, Machine) with a 5-tier PnL outcome (Strong profit to Heavy loss)
- Enforce matching 7d or 30d duration_only scopes across PnL summary and per-token position details
- Measure heavy-loss position share across the fetched page using a -50% realized return threshold
- Allow --skip-first-funded and --skip-transactions to cut CU from 150 down to 60 without losing the style label

## When to use and not for

### Use when

- "What kind of trader is Solana wallet <WALLET_ADDRESS>? Is it a bot or a swing trader?"
- "Classify <WALLET_ADDRESS>'s trading style over the last 7 days."
- "How many trades per day does <WALLET_ADDRESS> execute, and what share of its positions lost over 50%?"

### Disambiguation

If the user asks 'evaluate this trader' without specifying whether they want a behavioral style label or a 0-100 quality score, ask: 'Do you want a behavioral frequency x PnL style label (`skill-wallet-style`, 60-150 CU) or a 0-100 four-pillar Alpha score (`skill-wallet-score`, 120-190 CU)?'

### Not for

- A 0-100 numerical Alpha score with 90-day sustainability caps: use `skill-wallet-score`.
- Side-by-side PnL across 24h, 7d, 30d, 90d, and all-time plus current holdings: use `skill-wallet-analysis`.
- 30-day daily net-worth chart snapshots and recent DEX swap cursor: use `skill-smart-money-profile`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-wallet-style --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana wallet address |
| `--duration` | No | `30d` | 7d \| 30d |
| `--pnl-method` | No | `wac` | wac \| net_cash |
| `--skip-positions` | No | `false` | Flag |
| `--skip-transactions` | No | `false` | Flag |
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
| 1 · `pnl` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `--duration` (`7d` \| `30d`, default `30d`), `--pnl-method`, `position_scope=duration_only` | Realized PnL $R$, total invested $I$, win rate $\text{WR}$, and total trade count $T$ | `frequency` tier, `roi`, and `pnl` tier | Required for classification | 30 |
| 2 · `pnl-details` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | `--address`, matching `--duration` (`7d` \| `30d`), `--pnl-method`, `limit=100` | Up to 100 token positions -> `observedPositions` and `lossShare` ($\text{pct}_i < -0.5$) | `Strong profit` and `Heavy loss` rules | Required for classification (omitted by `--skip-positions`) | 30 |
| 3 · `first-funded` | `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`) | `--address` | First funding transaction and funder provenance | `data.sources` provenance context | Default (omitted by `--skip-first-funded`) | 40 |
| 4 · `transactions` | `portfolio.transactions` (`GET /v1/wallet/tx_list`) | `--address`, `limit=100` | Up to 100 recent wallet transactions (transfers, swaps, program calls) | `data.sources` activity sample | Default (omitted by `--skip-transactions`) | 50 |

- **Total CU by mode**: Default: 150 CU (4 calls). Classification-only (`--skip-first-funded --skip-transactions`): 60 CU (2 calls).
- **Stop rule**: Default runs all 4 steps (150 CU). Passing `--skip-first-funded --skip-transactions` stops after Step 2 (`pnl-details`) at 60 CU with the complete `style` classification intact.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (with provenance & tx sample) | 4 | 150 CU | Style classification + up to 100 positions + first-funding provenance + 100 recent transactions. |
| Classification-only (`--skip-first-funded --skip-transactions`) | 2 | 60 CU | Identical `Frequency · PnL` style label, `dailyTrades`, `roi`, and `lossShare` (saves 90 CU). |

### Mode by step matrix

| Step | Default (150 CU) | `--skip-first-funded --skip-transactions` (60 CU) | `--skip-positions` (120 CU) | Consequence when skipped |
| --- | :---: | :---: | :---: | --- |
| 1 · `pnl` (`portfolio.pnl-summary`) | ✅ | ✅ | ✅ | Always runs (30 CU). |
| 2 · `pnl-details` (`portfolio.pnl-details`) | ✅ | ✅ | - | `style` becomes `null` (`Position details unavailable`). |
| 3 · `first-funded` (`portfolio.first-funded`) | ✅ | - | ✅ | Funding provenance omitted; `style` classification unaffected (saves 40 CU). |
| 4 · `transactions` (`portfolio.transactions`) | ✅ | - | ✅ | Recent 100-tx list omitted; `style` classification unaffected (saves 50 CU). |

### Cost and budget

Use `--skip-first-funded --skip-transactions` whenever you only need the style label and metrics: it reduces cost by 60% (150 CU -> 60 CU).

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-wallet-style --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-wallet-style --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-wallet-style --help` from any directory to inspect all flags.

## Conclusion logic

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

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `style`, `frequency`, `pnl`, `dailyTrades`, `roi`, `lossShare`, and `observedPositions` from `data.skillAnalysis.findings[0]`.
- State the requested `--duration` (`7d` or `30d`), `--pnl-method`, realized/unrealized USD PnL, and win rate from `data.metrics[0]`.
- Summarize first-funding provenance and recent transactions if fetched (or note if skipped).
- Report the 100-position sample bound, `missing` items, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Style headline**: wallet address, window (`7d` or `30d`), `style` (`Frequency · PnL`), `dailyTrades`, and realized `roi`.
2. **Supporting metrics**: realized/unrealized USD PnL, win rate, `lossShare` (% of `observedPositions` below `-50%` realized return), and accounting method.
3. **Provenance & recent activity** *(omit skipped steps)*: first-funding source and recent transaction highlights.
4. **Coverage and CU footer**: 100-row sample reminder, `missing`, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-wallet-style --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
wallet FtFtF8iamFC3gCv5VYUTBd1G4r1XEc1TbcHyuy6hkJPQ · last 30d
Style: Machine · Break-even
12,917 trades per day · realized ROI 0.04%
Win rate 85.6% · loss share 9% of 100 positions
```

**How to read this output**: Over 30 days, wallet FtFt...kJPQ averaged 12,917 trades/day (`Machine`, well above 50/day) with +0.04% realized ROI (`|roi| <= 10%`) and only 9% heavy-loss positions, classifying it as `Machine · Break-even`: a classic high-frequency market-making or arbitrage bot unsuitable for manual human copy-trading.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Only `--duration 7d` and `--duration 30d` are valid; other durations fail preflight.
- Note that `roi` and `lossShare` in `findings[0]` are raw ratios (`0.0004` = `0.04%`, `0.09` = `9%`); convert to percentages when presenting to humans.

### What this result does not prove

- `Machine` frequency (>50 trades/day) indicates automated execution pace, not whether the bot is profitable after priority fees and Jito tips.
- Trade frequency does not measure average holding duration (a wallet opening 15 positions/day for multi-day holds still registers as `Frequent`).
- `lossShare` counts only realized return `< -50%` across up to 100 positions; unrealized bagholding on unsold tokens does not raise realized `lossShare`.
- First-funding timestamp is provenance, not verified wallet age.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- 7d or 30d windows only
- Reads up to 100 positions per run

### Execution notes

- Style classification supports 7d or 30d only, with matching summary and position scopes. Missing, empty, incompatible or skipped positions can make classification unavailable.
- The default position and optional transaction requests each return up to 100 rows. Loss share describes fetched positions; it is not a full wallet census.
- Frequency and PnL do not establish holding time, intent or trader identity. First funding does not establish wallet age; the result is not a return forecast.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Wallet Style uses 7d or 30d`): pass `--duration 7d` or `--duration 30d`.
- Partial result (`style: null`): occurs when the wallet made zero `duration_only` investments in the window or `--skip-positions` was set.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-wallet-score` | Score the wallet 0-100 across Profitability, Consistency, Quality, and Activity (penalizing open unrealized losses). |
| `skill-wallet-analysis` | Inspect all 5 PnL windows (`24h` through `all`) and current portfolio holdings. |
| `skill-smart-money-profile` | Inspect recent swaps (`portfolio.trades`) and 30 daily net-worth snapshots. |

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

With default options and a sample input (`--address eJpBLoF3bgXpzjxqJRAvMchjEo4EqdAmiQh3ASmEtZT`) this skill makes **4 requests** for an estimated **150 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 2 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |
| 3 | `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | 40 | Lite |
| 4 | `portfolio.transactions` | `GET /v1/wallet/tx_list` | 50 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
