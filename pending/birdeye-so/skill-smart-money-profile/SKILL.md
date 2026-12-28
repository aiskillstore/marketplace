---
name: skill-smart-money-profile
description: "Profile a Solana wallet across 7-day and 30-day PnL, per-token positions, current holdings, recent swaps, first-funding provenance and 30 daily net-worth snapshots."
---

<!-- Generated from src/workflows/skill-smart-money-profile/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Profile

Profiles one Solana wallet across 7-day and 30-day duration_only PnL summaries, per-token PnL details, current holdings, first-funding provenance, DEX swaps before --to (/trader/txs/seek_by_time), and 30 daily net-worth snapshots (/wallet/v2/net-worth).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-smart-money-profile`
- **Supported chains**: `solana`

## Concept and core capabilities

Build a deep trader dossier on a wallet surfaced from Smart Wallets, Top Traders, or a KOL feed. Compared with `skill-wallet-analysis`, this skill locks PnL horizons to `7d` and `30d` (60 CU), swaps the generic 50-CU beta tx list for Birdeye's 12-CU trader swap endpoint (`GET /trader/txs/seek_by_time` anchored at `before_time = to`), and adds 30 daily balance-sheet snapshots (`GET /wallet/v2/net-worth`, 50 CU). Default cost is 222 CU across 7 calls (trimmable down to 110 CU with four `--skip-*` flags). Net-worth changes combine trading PnL, token price drift, deposits, and withdrawals, so balance growth is strictly separated from trading ROI.

### Core capabilities

- Compare 7d and 30d duration_only PnL summaries side by side under a consistent accounting method
- Combine up to 100 per-token PnL rows, 100 current holdings and up to 100 recent trader swaps before --to
- Track 30 daily net-worth snapshots while distinguishing transfer-affected net worth from trading ROI
- Support four --skip-* flags to drop optional evidence steps and reduce CU from 222 down to 110

## When to use and not for

### Use when

- "Build a full trader profile on Solana wallet <WALLET_ADDRESS>, including its 30-day net-worth curve and recent swaps."
- "How did <WALLET_ADDRESS>'s net worth change over the past 30 days compared with its 7d and 30d trading PnL?"
- "Inspect the recent DEX swaps and current positions of smart-money candidate <WALLET_ADDRESS>."

### Disambiguation

If the user asks to 'find smart money profiles' without giving a wallet address, ask: 'This skill profiles one known wallet (`--address`); do you want to discover candidate wallets across today's market first (`skill-smart-wallets`)?'

### Not for

- Discovering smart-money wallets when you do not yet have a wallet address: use `skill-smart-wallets`.
- Finding smart-trader wallets holding a specific token mint: use `skill-smart-money-holders`.
- Ranking 2 to 10 known wallets side by side: use `skill-smart-money-leaderboard`.
- Computing a 0-100 numerical Alpha score: use `skill-wallet-score`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-smart-money-profile --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana wallet address |
| `--duration` | No | `30d` | 24h \| 7d \| 30d \| 90d |
| `--pnl-method` | No | `wac` | wac \| net_cash |
| `--from` | No | --to minus 30 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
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
| 1 · `pnl7` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `duration=7d`, `--pnl-method`, `position_scope=duration_only` | 7-day realized/unrealized/total PnL, win rate, and trade count | `data.metrics` short-horizon PnL | All modes | 30 |
| 2 · `pnl30` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | `--address`, `duration=30d`, `--pnl-method`, `position_scope=duration_only` | 30-day realized/unrealized/total PnL, win rate, and trade count | `data.metrics` monthly PnL | All modes | 30 |
| 3 · `pnl-details` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | `--address`, `--duration` (default `30d`), `--pnl-method`, `limit=100` | Up to 100 per-token PnL rows | `data.sources` token-by-token breakdown | Default (omitted by `--skip-positions`) | 30 |
| 4 · `holdings` | `portfolio.holdings` (`GET /wallet/v2/current-net-worth`) | `--address`, `limit=100` | Current net worth and up to 100 token holdings + priced-page weights | `data.metrics` holdings snapshot | Default (omitted by `--skip-portfolio`) | 30 |
| 5 · `first-funded` | `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`) | `--address` | First funding transaction and funder address | `data.sources` provenance | Default (omitted by `--skip-first-funded`) | 40 |
| 6 · `trades` | `portfolio.trades` (`GET /trader/txs/seek_by_time`) | `--address`, `before_time=to`, `limit=100` | Up to 100 DEX swaps at or before `--to` (no `--from` lower cutoff on this endpoint) | `data.sources` swap tape | Default (omitted by `--skip-transactions`) | 12 |
| 7 · `net-worth-history` | `portfolio.net-worth-history` (`GET /wallet/v2/net-worth`) | `--address`, UTC `YYYY-MM-DD HH:mm:ss` formatted from `--to`, `count=30` | 30 daily net-worth snapshots ending at `--to` | `data.sources` net-worth trajectory | All modes | 50 |

- **Total CU by mode**: Default: 222 CU (7 calls). Core PnL + net-worth curve (`--skip-positions --skip-portfolio --skip-first-funded --skip-transactions`): 110 CU (3 calls).
- **Stop rule**: Default runs all 7 steps (222 CU). Optional `--skip-positions` (-30 CU), `--skip-portfolio` (-30 CU), `--skip-first-funded` (-40 CU), and `--skip-transactions` (-12 CU) skip Steps 3-6 selectively.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (full 7-step dossier) | 7 | 222 CU | 7d & 30d PnL + 100 positions + 100 holdings + first funding + 100 recent swaps + 30 daily net-worth points. |
| Lean trader profile (`--skip-first-funded`) | 6 | 182 CU | Full PnL, positions, holdings, swaps, and 30d net-worth curve without 40-CU funding provenance. |
| PnL & net-worth trajectory only (all four `--skip-*` flags) | 3 | 110 CU | 7d/30d PnL summaries + 30 daily net-worth snapshots. |

### Mode by step matrix

| Step | Default (222 CU) | `--skip-first-funded` (182 CU) | All `--skip-*` (110 CU) | Consequence when skipped |
| --- | :---: | :---: | :---: | --- |
| 1-2 · `pnl7`, `pnl30` (`portfolio.pnl-summary`) | ✅ | ✅ | ✅ | Always run (60 CU combined). |
| 3 · `pnl-details` (`portfolio.pnl-details`) | ✅ | ✅ | - | Per-token PnL rows omitted (saves 30 CU). |
| 4 · `holdings` (`portfolio.holdings`) | ✅ | ✅ | - | Current holdings breakdown omitted (saves 30 CU). |
| 5 · `first-funded` (`portfolio.first-funded`) | ✅ | - | - | First-funding provenance omitted (saves 40 CU). |
| 6 · `trades` (`portfolio.trades`) | ✅ | ✅ | - | Recent 100 DEX swaps omitted (saves 12 CU). |
| 7 · `net-worth-history` (`portfolio.net-worth-history`) | ✅ | ✅ | ✅ | Always runs (50 CU); supplies 30 daily balance snapshots. |

### Cost and budget

Note that Step 6 (`portfolio.trades`) costs only 12 CU (compared with 50 CU for `portfolio.transactions` in `skill-wallet-analysis`), while Step 5 (`first-funded`, 40 CU) and Step 7 (`net-worth-history`, 50 CU) account for ~41% of the default 222 CU budget.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-smart-money-profile --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-smart-money-profile --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-smart-money-profile --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Balance-Sheet vs. Trading-PnL Separation and Cursor Scope Rules**

### 1. Net-worth accounting identity vs. trading PnL

Between two net-worth snapshots $\text{NW}(t_0)$ and $\text{NW}(t_1)$ from `/wallet/v2/net-worth`, total balance change decomposes into:

$$\Delta \text{NW} = \text{NW}(t_1) - \text{NW}(t_0) = \Pi_{\text{realized}} + \Delta \Pi_{\text{unrealized (all held assets)}} + \text{CF}_{\text{inbound transfers}} - \text{CF}_{\text{outbound transfers}}$$

Therefore $\Delta \text{NW} / \text{NW}(t_0)$ is **never** trading ROI: profit sweeping to a vault makes $\Delta \text{NW} < 0$ on a winning trader, while external SOL top-ups make $\Delta \text{NW} > 0$ on a losing trader. Compare $\Delta \text{NW}$ alongside `pnl7` and `pnl30` ($R_{7\text{d}}, R_{30\text{d}}$) to detect whether a wallet compounds profits or sweeps gains out.

### 2. Three distinct time scopes in one run

1. **Summaries (`pnl7`, `pnl30`)**: fixed overlapping 7-day and 30-day `duration_only` windows ending now.
2. **Positions (`pnl-details`)**: governed by `--duration` (default `30d`).
3. **Swaps (`trades`)**: `/trader/txs/seek_by_time` takes `before_time = to` and `limit = 100` with **no** `after_time = from` cutoff; quiet wallets may show swaps older than 30d, whereas high-frequency bots fill all 100 rows within minutes.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Compare `7d` and `30d` PnL summaries (`realizedPnlUsd`, `unrealizedPnlUsd`, `totalPnlUsd`, `winRate`, `trades`, `pnlMethod`) side by side from `data.metrics`.
- Summarize the 30-day net-worth trajectory from `net-worth-history`, explicitly noting that net-worth changes include deposits and withdrawals.
- Highlight current holdings, top per-token positions, recent swaps before `--to` (noting the time span covered by the 100-swap sample), and first-funding provenance for steps that ran.
- Report any `data.missing` items, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Profile header**: wallet address, accounting method, observation timestamp `--to`, and `meta.retrievedAt`.
2. **7d vs. 30d PnL comparison** *(overlapping, not additive)*: realized, unrealized, total PnL, win rate, and trade count.
3. **30-day net-worth trajectory**: start/end/min/max net worth across the 30 daily snapshots (with transfer-cashflow caveat).
4. **Holdings, positions, recent swaps & provenance** *(omit skipped steps)*: top current holdings, top 30d token winners/losers, latest DEX swaps, and first funding.
5. **Coverage and CU footer**: 100-row page limits, `data.missing`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-smart-money-profile --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
wallet FtFtF8iamFC3gCv5VYUTBd1G4r1XEc1TbcHyuy6hkJPQ · Smart Money Profile
window  realized    total       win rate   trades
7d       -$57.87K  -$145.65K     81.6%   27,996
30d      +$31.07K   -$56.96K     85.6%  387,507
Also returns position details, holdings and first funding
```

**How to read this output**: Wallet FtFt...kJPQ booked +$31.07K realized PnL over 30d (85.6% win rate across 387,507 trades) but -$57.87K realized PnL over the most recent 7d, with -$88.6K in open unrealized losses pulling both total PnL windows negative. Pairing `pnl7`/`pnl30` with 30 daily net-worth snapshots shows whether the operator withdrew earlier realized gains or watched total equity erode.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never compute `ROI %` from `net-worth-history` start-to-end balances.
- Check timestamps on `trades` rows rather than assuming all 100 swaps occurred inside `--from`..`--to`.

### What this result does not prove

- Rising net worth does not prove profitable trading (inbound transfers inflate balances).
- Falling net worth does not prove trading losses (smart traders routinely sweep profits to cold storage or CEXs).
- `portfolio.trades` covers DEX swaps only, not SPL token transfers, staking, or bridge movements.
- Calling this skill on an arbitrary address does not mean Birdeye labels that wallet `smart_trader`.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- One wallet per run; up to 100 positions, holdings and trades
- Net-worth change includes deposits and withdrawals

### Execution notes

- Profiles one supplied wallet using overlapping 7d/30d summaries. Position duration and the trade time cursor are separate inputs; do not merge incompatible scopes.
- Default positions, holdings and trades each cover at most 100 rows, and net-worth history requests 30 daily snapshots. Trades are swaps, not complete transfer history.
- Net-worth changes include deposits and withdrawals; neither those changes nor the smart-money label establish trading ROI or future returns. First funding is provenance only.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` when `--from` and `--to` are supplied separately: always pass `--from <UNIX> --to <UNIX>` together (or omit both to anchor `--to` at current UTC time).
- Note on `--short`: truncates raw arrays in `data.sources` (`pnl-details`, `holdings`, `trades`, `net-worth-history`) to 5 preview items on stdout; omit `--short` when plotting all 30 daily net-worth points.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-wallet-score` | Compute a 0-100 four-component Alpha score with 90d sustainability caps. |
| `skill-smart-wallets` | Discover new candidate smart-money wallets from Birdeye's 1d smart-money token feed. |
| `skill-smart-money-leaderboard` | Compare up to 10 candidate wallets side by side before profiling the winner. |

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

With default options and a sample input (`--address eJpBLoF3bgXpzjxqJRAvMchjEo4EqdAmiQh3ASmEtZT`) this skill makes **7 requests** for an estimated **222 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 2 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 3 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |
| 4 | `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | 30 | Standard |
| 5 | `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | 40 | Lite |
| 6 | `portfolio.trades` | `GET /trader/txs/seek_by_time` | 12 | Standard |
| 7 | `portfolio.net-worth-history` | `GET /wallet/v2/net-worth` | 50 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
