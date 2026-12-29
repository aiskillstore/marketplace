---
name: skill-top-trader-analysis
description: "List up to 10 top traders of a Solana token over 30m to all-time, sorted by volume, trades, PnL or remaining holdings, returning buy/sell USD volume, trade counts, realized and unrealized PnL, and wallet tags."
---

<!-- Generated from src/workflows/skill-top-trader-analysis/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Top Trader Analysis

Fetches up to 10 ranked traders of a Solana token over a chosen relative window (30m to all_time) via Birdeye Top Traders (/defi/v2/tokens/top_traders), separating USD buy/sell volume, realized vs. unrealized token PnL, and remaining token holdings.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-top-trader-analysis`
- **Supported chains**: `solana`

## Concept and core capabilities

Identify which wallets drove volume or extracted the most profit on one specific Solana token during a relative window (`30m` up to `all_time`, default `24h`) in a single 30 CU request. Users choose `--trader-sort` (`volume_usd`, `trade`, `total_pnl`, `realized_pnl`, `unrealized_pnl`, or `hold_volume`). The normalizer keeps USD trade flows (`buyUsd`, `sellUsd`, `volumeUsd`), realized vs. unrealized PnL (`realizedPnlUsd`, `unrealizedPnlUsd`), and current token balance (`holdingUsd`, `holdingTokens`) distinct, and tags every figure with `pnlScope: "this token only"` so single-token windfalls are never mistaken for overall wallet skill.

### Core capabilities

- Rank up to 10 traders of a Solana token across 16 relative windows from 30m to all_time
- Sort by USD volume, trade count, total PnL, realized PnL, unrealized PnL or remaining token holdings
- Separate USD buy/sell volumes, realized vs. unrealized PnL and remaining position value
- Scope all PnL figures strictly to the queried token and window without extrapolating wallet-wide returns

## When to use and not for

### Use when

- "Who made the most realized profit trading <SOLANA_MINT> in the last 24 hours?"
- "Show the top 10 wallets by USD trading volume on <SOLANA_MINT> over the last 7 days."
- "Which top traders of <SOLANA_MINT> still hold a position right now?"
- "Who are the all-time biggest PnL winners on <SOLANA_MINT>?"

### Disambiguation

If the user asks for 'top traders on <TOKEN>' without saying whether to rank by volume or profit, ask: 'Should I rank traders by USD volume (`--trader-sort volume_usd`, default) or by realized profit (`--trader-sort realized_pnl`)?'

### Not for

- Evaluating a trader wallet's overall portfolio PnL, win rate, or copy-trade alpha across all tokens: use `skill-wallet-analysis` or `skill-wallet-score`.
- Finding the largest passive holders regardless of recent trading: use `skill-top-holder-analysis`.
- Tracking KOL cohort buy/sell net flow (Top Traders tag filter does not support `kol`): use `skill-kol-signal`.
- Discovering smart-money wallets across the whole market without a specific token: use `skill-smart-wallets`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-top-trader-analysis --address <SOLANA_ADDRESS> --trader-window 24h --trader-sort realized_pnl --scan-limit 10 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--trader-window` | No | `24h` | 30m \| 1h \| 2h \| 4h \| 6h \| 8h \| 12h \| 24h \| 2d \| 3d \| 7d \| 14d \| 30d \| 60d \| 90d \| all_time |
| `--trader-sort` | No | `volume_usd` | volume_usd \| trade \| total_pnl \| realized_pnl \| unrealized_pnl \| hold_volume |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50; effective page capped at 10 |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `traders` | `token.top-traders` (`GET /defi/v2/tokens/top_traders`) | `--address`, `--trader-window` (default `24h`), `--trader-sort` (default `volume_usd`), `--scan-limit` (capped at `10`) | Up to 10 trader rows: `wallet` (`owner`), `volumeUsd`, `buyUsd`, `sellUsd`, `buyTrades`, `sellTrades`, `realizedPnlUsd`, `unrealizedPnlUsd`, `holdingTokens`, `holdingUsd`, `labels` | `Top traders · token-specific results` table | Default (single-step fixed pipeline) | 30 |

- **Total CU by mode**: 30 CU fixed before retries.
- **Stop rule**: Single-step fixed pipeline: stops after 1 `token.top-traders` call (max 10 rows per request; rejects `--from/--to` and `--step-overrides`).

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (`--trader-window 24h --trader-sort volume_usd`) | 1 | 30 CU | Up to 10 ranked traders on the queried token with buy/sell USD, realized/unrealized PnL, holdings, and Birdeye tags. |

### Mode by step matrix

| Step | Default (30 CU) | Consequence when skipped |
| --- | :---: | --- |
| 1 · `traders` (`token.top-traders`) | ✅ | Always runs; capped at 10 rows by the upstream `/defi/v2/tokens/top_traders` endpoint. |

### Cost and budget

Fixed 30 CU per run. Follow up on 1 to 3 interesting `owner` wallets using `skill-wallet-score` (120-190 CU) or `skill-smart-money-leaderboard` (90 CU/wallet) to verify wallet-wide consistency.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-top-trader-analysis --address <SOLANA_ADDRESS> --trader-window 24h --trader-sort realized_pnl --scan-limit 10 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-top-trader-analysis --address <SOLANA_ADDRESS> --trader-window 24h --trader-sort realized_pnl --scan-limit 10 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-top-trader-analysis --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Token-Scoped PnL and Ranking Accounting**

### Ranking and accounting separation

1. **Window constraint**: `--trader-window` accepts 16 relative windows $\{\texttt{30m}, \texttt{1h}, \texttt{2h}, \texttt{4h}, \texttt{6h}, \texttt{8h}, \texttt{12h}, \texttt{24h}, \texttt{2d}, \texttt{3d}, \texttt{7d}, \texttt{14d}, \texttt{30d}, \texttt{60d}, \texttt{90d}, \texttt{all\_time}\}$. Arbitrary Unix `--from/--to` timestamps are rejected at preflight.
2. **Sort basis**:
   - `volume_usd`: total USD turnover ($\texttt{volumeBuyUSD} + \texttt{volumeSellUSD}$); high turnover frequently identifies MEV, arbitrage, or market-making bots with negative realized PnL.
   - `realized_pnl` / `unrealized_pnl` / `total_pnl`: token-specific USD profit over the window.
   - `hold_volume`: current token balance held by traders active in the window.
3. **Strict scope rule**: $\Pi_{w, \text{token}}$ applies solely to this mint. Current `holdingUsd` is a point-in-time balance and does not prove the tokens were bought inside `traderWindow`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `window` (`traderWindow`), `ranking` (`traderSort`), `observedTraders`, and `pnlScope: "this token only"` from `findings[0].summary`.
- Render the ranked trader table (`rank`, `wallet`, `volumeUsd`, `buyUsd`, `sellUsd`, `realizedPnlUsd`, `unrealizedPnlUsd`, `holdingUsd`, and `labels` when present).
- Highlight whether top traders still hold (`holdingUsd > 0`) or have fully exited (`$0.00`).
- Report pagination (`limit <= 10`, `hasMore`), `meta.retrievedAt`, and `meta.cu` (30 CU).

### Display template

Use this fixed section order:
1. **Ranking summary**: token mint, relative `window`, `ranking` sort field, `observedTraders` (max 10), and token-only PnL scope notice.
2. **Top traders table**: `#`, `Wallet`, `Volume USD`, `Buy USD`, `Sell USD`, `Realized PnL`, `Unrealized PnL`, `Current Holding USD`, `Tags`.
3. **Coverage and CU footer**: 10-trader single-page limit note, `missing` items, `meta.retrievedAt`, and `meta.cu` (30 CU).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-top-trader-analysis --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --trader-window 24h --trader-sort realized_pnl --scan-limit 10 --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · top traders, 24h, by USD volume
#  wallet                                          volume     realized PnL   holding
1  Cfq1ts1iFr1eUWWBm8eFxUzm5R3YA3UvMZznwiShbgZt    $3.01M      -$7.72K     $412.28K
2  8UhbNoBXmGoxJr2TeWW8wmSMoWmjS2rTT2tVJxzuTogC    $2.08M      -$7.13K     $310.11K
3  9pkFKCR1mdS31JxjKdtmWg2awZUg6vJUYVY722DAcXzv    $2.07M         $101      $0.00
4  BBvQteuawKB2UtExfevL8HYLjWWsgmWXsp922vFbvCfT    $1.92M      -$3.26K     $661.14K
5  A8A9GoxfmcjY2QAQ8tYS98SqDBF6hUFDmxAKBsLw29sL    $1.50M         $103         $4
```

**How to read this output**: Sorted by 24h USD volume on PUMP, the top two wallets traded $3.01M and $2.08M yet booked -$7.72K and -$7.13K in realized PnL while still holding $412K and $310K (typical of market-making or high-turnover flow). Re-run with `--trader-sort realized_pnl` if you want directional winners instead of volume leaders.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Match `--trader-sort` to user intent: use `realized_pnl` or `total_pnl` for 'most profitable traders' and `volume_usd` for 'biggest / most active traders'.
- Always state that PnL applies to this token only.

### What this result does not prove

- Highest trading volume does not imply profitability or smart-money alpha (MEV and wash-trade bots often top `volume_usd`).
- High realized profit on one token can come from an insider airdrop or zero-cost transfer rather than repeatable trading skill.
- Positive `holdingUsd` does not prove those tokens were purchased during `traderWindow`.
- A 10-row page does not capture collective retail or cohort net flow across thousands of wallets.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 10 traders per run
- PnL covers this token only, not the whole wallet

### Execution notes

- One page of at most ten traders; scan-limit is capped at ten. Ranking and PnL apply to this token and the requested provider window.
- Current holdings do not prove purchases in the window. Missing PnL/holding fields remain unknown; highest volume does not imply trading skill.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Top Traders uses traderWindow, not historical from/to`): remove `--from`/`--to` and choose a relative `--trader-window` (`30m..all_time`).
- Note on `--scan-limit`: values above `10` (up to `50`) are accepted by the shared CLI flag but clamped to `10` by `/defi/v2/tokens/top_traders`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-wallet-score` | Vet a profitable trader from this table across their full 30d/90d wallet history. |
| `skill-smart-money-holders` | Focus specifically on Birdeye `smart_trader`-labeled holders and their hourly flow. |
| `skill-kol-signal` | Measure KOL buy/sell flow (since `top_traders` tag filtering excludes `kol`). |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **1 request** for an estimated **30 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.top-traders` | `GET /defi/v2/tokens/top_traders` | 30 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
