---
name: skill-wallet-analysis
description: "Inspect a Solana wallet's portfolio and performance across up to five PnL windows (24h, 7d, 30d, 90d and all-time), alongside per-token positions, current holdings, transactions and first funding."
---

<!-- Generated from src/workflows/skill-wallet-analysis/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Analysis

Fetches 1 to 5 distinct duration_only PnL summary windows (24h, 7d, 30d, 90d, all) alongside optional per-token positions, current net-worth holdings, first-funding provenance, and recent transactions for one Solana wallet.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-wallet-analysis`
- **Supported chains**: `solana`

## Concept and core capabilities

Give a complete multi-horizon portfolio and PnL statement for a Solana wallet without collapsing nested windows into a single distorted total. By default (9 calls, 300 CU), the skill queries all 5 PnL horizons (`24h`, `7d`, `30d`, `90d`, `all` at 30 CU each), one 100-row per-token PnL page (`--duration`, default `30d`, 30 CU), one 100-row current holdings page (30 CU), first-funding provenance (40 CU), and 100 recent transactions (50 CU). Because `24h` sits inside `7d`, `7d` inside `30d`, and so on, windows are displayed side by side and never summed. Users can narrow `--intervals` (for example `--intervals 7d,30d`) and combine four `--skip-*` flags to tailor cost anywhere from 300 CU down to 30 CU.

### Core capabilities

- Compare realized and unrealized PnL, cashflows, trade counts and win rates across 1 to 5 distinct windows (24h, 7d, 30d, 90d, all)
- Keep overlapping PnL windows strictly separate so overlapping profits or losses are never summed
- Fetch up to 100 per-token PnL positions, 100 current holdings, 100 transactions and first-funding provenance
- Support --intervals and four --skip-* flags to trim cost from 300 CU down to as low as 30 CU

## When to use and not for

### Use when

- "Give me a full breakdown of Solana wallet <WALLET_ADDRESS>: PnL across 24h/7d/30d/90d/all, current holdings, and recent trades."
- "Compare <WALLET_ADDRESS>'s 7d and 30d PnL side by side without fetching transactions or funding."
- "What tokens does <WALLET_ADDRESS> currently hold, and what were its biggest 30d winners and losers?"

### Disambiguation

If the user simply says 'check wallet <ADDRESS>' and CU budget matters, ask: 'Full multi-window Wallet Analysis costs 300 CU (9 calls); would you like the full 5-window + portfolio view, a compact 7d/30d PnL + holdings check (`--intervals 7d,30d --skip-transactions --skip-first-funded`, 120 CU), or a 0-100 Alpha score (`skill-wallet-score`)?'

### Not for

- A 0-100 numerical trader quality score: use `skill-wallet-score`.
- A behavioral frequency x PnL style label (`Rare..Machine` x `Strong profit..Heavy loss`): use `skill-wallet-style`.
- 30 daily historical net-worth chart points and DEX swap seek-by-time cursor: use `skill-smart-money-profile`.
- Ranking multiple wallets against each other: use `skill-smart-money-leaderboard`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-wallet-analysis --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana wallet address |
| `--intervals` | No | `["24h","7d","30d","90d","all"]` | Comma-separated 24h \| 7d \| 30d \| 90d \| all (1–5 items) |
| `--duration` | No | `30d` | 24h \| 7d \| 30d \| 90d |
| `--pnl-method` | No | `wac` | wac \| net_cash |
| `--skip-positions` | No | `false` | Flag |
| `--skip-portfolio` | No | `false` | Flag |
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
| 1..w · `pnl-<interval>` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, each window in `--intervals` (1..5 of `24h,7d,30d,90d,all`), `--pnl-method` | Per-window realized, unrealized, total PnL (USD), win rate, wins/losses, and trade count | `data.metrics` multi-window PnL table | Always runs ($w \in [1, 5]$, default 5) | 30 × w (default 150) |
| w+1 · `pnl-details` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | `--address`, `--duration` (default `30d`), `--pnl-method`, `limit=100` | Up to 100 per-token PnL breakdowns for the selected `--duration` | `data.sources` per-token winners/losers | Default (omitted by `--skip-positions`) | 30 |
| w+2 · `holdings` | `portfolio.holdings` (`GET /wallet/v2/current-net-worth`) | `--address`, `limit=100` | Total net worth and up to 100 current token balances + priced-page weights | `data.metrics` holdings table | Default (omitted by `--skip-portfolio`) | 30 |
| w+3 · `first-funded` | `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`) | `--address` | First funding transaction and funder wallet | `data.sources` provenance | Default (omitted by `--skip-first-funded`) | 40 |
| w+4 · `transactions` | `portfolio.transactions` (`GET /v1/wallet/tx_list`) | `--address`, `limit=100` | Up to 100 recent wallet transactions | `data.sources` recent activity | Default (omitted by `--skip-transactions`) | 50 |

- **Total CU by mode**: Default (`5` intervals + all 4 enrichments): $150 + 30 + 30 + 40 + 50 = 300$ CU (9 calls). Minimum (`--intervals 30d` + all four `--skip-*` flags): 30 CU (1 call).
- **Stop rule**: Executes $w$ summary steps (`w = intervals.length`) plus whichever of the 4 optional steps are not disabled by `--skip-*`.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (5 windows + full enrichment) | 9 | 300 CU | 24h/7d/30d/90d/all PnL + 30d per-token positions + holdings + first funding + 100 recent transactions. |
| Compact portfolio (`--intervals 7d,30d --skip-first-funded --skip-transactions`) | 4 | 120 CU | 7d & 30d PnL summaries + 30d per-token positions + current holdings (saves 180 CU). |
| Summary-only (`--intervals 7d,30d,90d --skip-positions --skip-portfolio --skip-first-funded --skip-transactions`) | 3 | 90 CU | Side-by-side PnL curve across selected windows at 30 CU per window. |

### Mode by step matrix

| Step | Default (300 CU) | Compact (120 CU) | Summary-only (30 × w CU) | Consequence when skipped |
| --- | :---: | :---: | :---: | --- |
| `pnl-<interval>` (`portfolio.pnl-summary`) | ✅ (5 windows) | ✅ (`7d,30d`) | ✅ ($w$ windows) | Unrequested intervals are omitted (saving 30 CU each). |
| `pnl-details` (`portfolio.pnl-details`) | ✅ | ✅ | - | Per-token winners and losers breakdown omitted (saves 30 CU). |
| `holdings` (`portfolio.holdings`) | ✅ | ✅ | - | Current wallet net worth and held token balances omitted (saves 30 CU). |
| `first-funded` (`portfolio.first-funded`) | ✅ | - | - | Initial funding provenance omitted (saves 40 CU). |
| `transactions` (`portfolio.transactions`) | ✅ | - | - | Recent 100-transaction feed omitted (saves 50 CU). |

### Cost and budget

Total planned CU follows the exact linear formula $\text{CU} = 30w + 30(1 - s_{\text{pos}}) + 30(1 - s_{\text{hold}}) + 40(1 - s_{\text{fund}}) + 50(1 - s_{\text{tx}})$, where $w \in [1, 5]$ is the unique interval count and $s_{\bullet} \in \{0, 1\}$ indicates each `--skip-*` flag.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-wallet-analysis --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-wallet-analysis --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-wallet-analysis --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Nested-Window Non-Additivity and Fetched-Page Portfolio Weights**

### 1. Nested PnL horizon invariant

The five available `duration_only` windows satisfy strict set inclusion ending at retrieval time $t_{\text{now}}$:

$$[t_{\text{now}} - 24\text{h},\, t_{\text{now}}] \subset [t_{\text{now}} - 7\text{d},\, t_{\text{now}}] \subset [t_{\text{now}} - 30\text{d},\, t_{\text{now}}] \subset [t_{\text{now}} - 90\text{d},\, t_{\text{now}}] \subseteq \text{all}$$

Never add realized PnL or trade counts across windows ($R_{7\text{d}} + R_{30\text{d}}$ double-counts the last 7 days). To isolate an intermediate slice (such as days 8 to 30), take differences of cumulative realized dollar totals under the **same** `pnl_method`: $R_{8..30\text{d}} = R_{30\text{d}} - R_{7\text{d}}$. Note also that per-token `pnl-details` uses the single `--duration` flag (default `30d`), independent of `--intervals`.

### 2. Priced-page portfolio weight (`observedWeightPct`)

For the fetched `portfolio.holdings` page ($m \le 100$ assets) with priced USD values $V_i \ge 0$ and priced page sum $V_{\text{page}} = \sum_{j : V_j \neq \text{null}} V_j$:

$$\text{observedWeightPct}_i = \begin{cases} \dfrac{V_i}{V_{\text{page}}} \times 100 & \text{if } V_i \neq \text{null and } V_{\text{page}} > 0 \\[8pt] \text{null} & \text{otherwise} \end{cases}$$

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Present a side-by-side PnL table across every requested `--intervals` window (`realizedPnlUsd`, `unrealizedPnlUsd`, `totalPnlUsd`, `winRate`, `trades`) from `data.metrics`, stating the `--pnl-method` (`wac` or `net_cash`) and that windows overlap.
- Summarize top held tokens (`symbol`, `valueUsd`, `observedWeightPct`) when `holdings` ran, noting the 100-asset page basis.
- Highlight notable per-token PnL positions (noting their separate `--duration`, default `30d`), first-funding provenance, and recent transactions for steps that ran.
- Report any skipped steps or `data.missing` entries, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Wallet header**: address, accounting method (`wac` / `net_cash`), requested PnL windows, and `meta.retrievedAt`.
2. **PnL by window table** *(labeled overlapping, not additive)*: `Window`, `Realized PnL`, `Unrealized PnL`, `Total PnL`, `Win Rate`, `Trades`.
3. **Current holdings** *(omit if `--skip-portfolio`)*: top priced holdings and `observedWeightPct` across the fetched page.
4. **Per-token positions, funding & recent activity** *(omit skipped sections)*: top winners/losers for `--duration`, first-funding source, and recent transactions.
5. **Coverage and CU footer**: 100-row page limits (and `--short` 5-row preview truncation if active), `data.missing`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-wallet-analysis --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
wallet FtFtF8iamFC3gCv5VYUTBd1G4r1XEc1TbcHyuy6hkJPQ · PnL by window (overlapping, not additive)
window  realized    unrealized   total       win rate     trades
7d       -$57.87K    -$88.87K   -$146.74K     81.6%     27,996
30d      +$31.07K    -$89.13K    -$58.05K     85.6%    387,507
90d      +$73.80K    -$89.25K    -$15.45K     93.8%  1,237,411
all      +$73.80K    -$89.25K    -$15.45K     93.8%  1,237,411
```

**How to read this output**: On wallet FtFt...kJPQ, 90d realized profit (+$73.80K) and 30d realized profit (+$31.07K) coexist with a -$57.87K 7d realized loss and -$89K unrealized drawdown. Viewing nested horizons side by side immediately exposes a recent 7-day regime breakdown that a single 30d or 90d headline would hide.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never sum PnL, volume, or trade counts across `24h`, `7d`, `30d`, `90d`, and `all`.
- Label per-token `pnl-details` with its own `--duration` (`30d` default) so readers do not assume it covers `all` time.

### What this result does not prove

- High current net worth does not prove trading profitability (balances reflect external transfers and deposits).
- Positive 90d realized PnL does not mean the strategy still works today if 24h and 7d windows turned sharply negative.
- One 100-row holdings or positions page is not a complete audit for hyper-active wallets holding thousands of dust tokens.
- First-funding provenance does not prove true wallet age or beneficial ownership.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Windows 24h, 7d, 30d, 90d and all; they overlap
- Up to 100 holdings, positions and transactions each

### Execution notes

- Select up to five distinct summary windows from 24h, 7d, 30d, 90d and all. These overlap and must not be added. Per-token positions use the separate duration input, default 30d.
- Default holdings, positions and transactions each cover one page of up to 100 rows; low-liquidity assets and provider history may be missing. --skip-* flags remove evidence, not just output.
- Net worth is not PnL, first funding is not proven age, and observed PnL is not copy-trade ROI. Preserve the accounting method and requested windows in comparisons.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` on `--intervals`: supply 1 to 5 comma-separated values from `24h`, `7d`, `30d`, `90d`, `all`.
- Note on `--short`: truncates raw arrays in `data.sources` (`pnl-details`, `holdings`, `transactions`) to 5 rows on stdout while preserving full summary `data.metrics` and SQLite history.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-wallet-score` | Condense matched 30d/90d PnL and positions into a single 0-100 Alpha score. |
| `skill-smart-money-profile` | Replace generic `/v1/wallet/tx_list` (50 CU) with trader swaps (`/trader/txs/seek_by_time`, 12 CU) plus 30 daily net-worth chart points. |
| `skill-wallet-style` | Classify trade pace and `-50%` heavy-loss position share in 60 CU. |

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

With default options and a sample input (`--address eJpBLoF3bgXpzjxqJRAvMchjEo4EqdAmiQh3ASmEtZT`) this skill makes **9 requests** for an estimated **300 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 2 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 3 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 4 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 5 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 6 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |
| 7 | `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | 30 | Standard |
| 8 | `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | 40 | Lite |
| 9 | `portfolio.transactions` | `GET /v1/wallet/tx_list` | 50 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
