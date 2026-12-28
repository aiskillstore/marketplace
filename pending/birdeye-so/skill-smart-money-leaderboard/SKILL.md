---
name: skill-smart-money-leaderboard
description: "Rank 1 to 10 supplied Solana wallets side by side on 30-day realized PnL percentile, 30-day win rate, unique token breadth and 7d-vs-30d win-rate momentum."
---

<!-- Generated from src/workflows/skill-smart-money-leaderboard/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Leaderboard

Deduplicates 1 to 10 supplied Solana wallet addresses, fetches matched 7-day PnL summary, 30-day PnL summary, and per-token position pages for each wallet (90 CU per wallet), and ranks eligible wallets on 30d win rate (40%), tie-averaged 30d PnL percentile (40%), token breadth (10%), and 7d-vs-30d momentum (10%).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-smart-money-leaderboard`
- **Supported chains**: `solana`

## Concept and core capabilities

Rank an explicit candidate shortlist of 1 to 10 Solana wallets fairly under identical accounting rules (`wac` or `net_cash`) and identical `duration_only` windows (`7d` and `30d`). Every unique wallet executes 3 requests (`7d` summary 30 CU + `30d` summary 30 CU + `positions` 30 CU = 90 CU/wallet, max 900 CU for 10 wallets). The relative scorer (`reference-ranking-corrected-v1`) fixes earlier reference bugs so higher 30d realized PnL always earns a higher tie-averaged percentile, combines it with 30d win rate, min-max normalized unique-token breadth, and clamped 7d-minus-30d win-rate momentum, and leaves any wallet with missing or mismatched summary metrics unranked (`rank: null, rankingScore: null`) at the bottom rather than inventing zero scores.

### Core capabilities

- Deduplicate 1 to 10 supplied Solana wallet addresses before planning (90 CU per unique wallet)
- Score eligible wallets on 30d win rate (40%), 30d PnL tie-averaged percentile (40%), token breadth (10%) and 7d-30d momentum (10%)
- Enforce identical accounting method (wac or net_cash) and duration_only 7d/30d scopes across every wallet
- Keep wallets with missing or mismatched comparison metrics unranked (rank: null) at the bottom rather than fabricating zeros

## When to use and not for

### Use when

- "Rank these 4 Solana wallets by 30-day trading performance: <W1>,<W2>,<W3>,<W4>."
- "Which of these candidate copy-trade wallets had the best 30d PnL and win-rate momentum?"
- "Estimate the CU to compare 8 Solana wallets on a leaderboard."

### Disambiguation

If the user asks 'show me the Solana smart-money leaderboard' without supplying wallet addresses, ask: 'Smart Money Leaderboard compares 1 to 10 wallet addresses you supply (`--wallets`); should I discover candidate wallets across today's market first (`skill-smart-wallets`), or do you have addresses to compare?'

### Not for

- Discovering top wallets market-wide without an input address list: use `skill-smart-wallets`.
- An absolute standalone 0-100 Alpha score that does not depend on peer comparison: use `skill-wallet-score`.
- Comparing more than 10 wallets in a single run (capped at 10 unique wallets; split larger cohorts or score individually with `skill-wallet-score`).

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-smart-money-leaderboard --wallets <WALLET_1,WALLET_2> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--wallets` | Yes | None | 1–10 comma-separated Solana wallet addresses |
| `--duration` | No | `30d` | 24h \| 7d \| 30d \| 90d |
| `--pnl-method` | No | `wac` | wac \| net_cash |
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
| 3i-2 · `wallet-<i>-7d` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | Wallet $i \in \{1,\dots,N\}$ from deduplicated `--wallets`, `duration=7d`, `--pnl-method` | 7d win rate $\text{WR}_{7,i}$ and 7d PnL summary | Momentum term $\Delta\text{WR}_i = \operatorname{clamp}(\text{WR}_{7,i} - \text{WR}_{30,i}, -0.5, 0.5)$ | Per supplied wallet ($N \in [1, 10]$) | 30 × N |
| 3i-1 · `wallet-<i>-30d` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | Wallet $i$, `duration=30d`, `--pnl-method`, `position_scope=duration_only` | 30d realized PnL $R_{30,i}$, 30d win rate $\text{WR}_{30,i}$, unique tokens $U_i = \texttt{counts.unique\_tokens}$ | 30d win-rate term, PnL percentile $P_i$, and breadth $\operatorname{minmax}(U_i)$ | Per supplied wallet ($N \in [1, 10]$) | 30 × N |
| 3i · `wallet-<i>-positions` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | Wallet $i$, `--duration` (default `30d`), `--pnl-method`, `limit=100` | Up to 100 per-token PnL rows per wallet | `data.sources` per-wallet token evidence | Per supplied wallet ($N \in [1, 10]$) | 30 × N |

- **Total CU by mode**: $90N$ CU across $3N$ calls for $N$ unique wallets (90 CU for 1 wallet, 180 CU for 2 wallets, 270 CU for 3 wallets, 450 CU for 5 wallets, 900 CU for 10 wallets).
- **Stop rule**: Deduplicates `--wallets` in input order first, then runs all $3N$ steps sequentially ($N \in [1, 10]$).

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Small comparison (`2..3` unique wallets) | 6..9 | 180..270 CU | Relative leaderboard + 7d/30d summaries + per-token PnL pages for each candidate. |
| Full cohort (`10` unique wallets, max) | 30 | 900 CU | Complete 10-wallet relative leaderboard and per-wallet position evidence. |

### Mode by step matrix

| Step | $N$ unique wallets ($90N$ CU, $1 \le N \le 10$) | Consequence when skipped |
| --- | :---: | --- |
| `wallet-<i>-7d` (`portfolio.pnl-summary`, `7d`) | ✅ ($N$ calls) | Supplies $\text{WR}_{7,i}$; missing 7d win rate leaves wallet $i$ unranked (`rank: null`). |
| `wallet-<i>-30d` (`portfolio.pnl-summary`, `30d`) | ✅ ($N$ calls) | Supplies $R_{30,i}$, $\text{WR}_{30,i}$, and $U_i$; missing values leave wallet $i$ unranked. |
| `wallet-<i>-positions` (`portfolio.pnl-details`) | ✅ ($N$ calls) | Supplies up to 100 per-token PnL rows per wallet in `data.sources`. |

### Cost and budget

Because cost scales linearly at $90N$ CU, always run `--estimate-cu` first and confirm `--max-cu` with the user when $N \ge 4$ ($\ge 360$ CU). Duplicate addresses in `--wallets` are automatically collapsed before planning so you never pay twice for the same wallet.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-smart-money-leaderboard --wallets <WALLET_1,WALLET_2> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-smart-money-leaderboard --wallets <WALLET_1,WALLET_2> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-smart-money-leaderboard --help` from any directory to inspect all flags.

## Conclusion logic

**Scoring model: Relative Multi-Wallet Ranking Formula (`reference-ranking-corrected-v1`)**

### 1. Eligibility filter

Let $\mathcal{E} \subseteq \{1,\dots,N\}$ ($M = |\mathcal{E}|$) be the subset of supplied wallets whose `7d` and `30d` summaries share identical wallet, `pnl_method`, and `position_scope = "duration_only"`, and have finite $R_{30,i}$, $\text{WR}_{30,i} \in [0, 1]$, $\text{WR}_{7,i} \in [0, 1]$, and $U_i = \texttt{unique\_tokens}_{30,i} \ge 0$. Any wallet $k \notin \mathcal{E}$ receives `rank: null, rankingScore: null`.

### 2. Normalization primitives over $\mathcal{E}$ ($M \ge 1$)

- **Tie-averaged 30d realized PnL percentile** (higher $R_{30,i} \implies$ higher $P_i \in (0, 1]$):
  $$P_i = \frac{\left|\{j \in \mathcal{E} : R_{30,j} < R_{30,i}\}\right| + \tfrac{1}{2}\left(\left|\{j \in \mathcal{E} : R_{30,j} = R_{30,i}\}\right| + 1\right)}{M}$$
- **Min-max feature scaling** (neutral $0.5$ when all eligible peers tie):
  $$\operatorname{minmax}(x_i, \mathbf{x}) = \begin{cases} 0.5 & \max_{j \in \mathcal{E}} x_j = \min_{j \in \mathcal{E}} x_j \\[6pt] \dfrac{x_i - \min_{j \in \mathcal{E}} x_j}{\max_{j \in \mathcal{E}} x_j - \min_{j \in \mathcal{E}} x_j} & \text{otherwise} \end{cases}$$
- **Clamped 7d-vs-30d win-rate momentum**:
  $$\Delta \text{WR}_i = \min\!\bigl(\max(\text{WR}_{7,i} - \text{WR}_{30,i},\, -0.5),\, 0.5\bigr)$$

### 3. Composite relative ranking score and tie-break order

$$\text{rankingScore}_i = \operatorname{round}_2\!\Bigl(100 \cdot \bigl(0.40\,\text{WR}_{30,i} + 0.40\,P_i + 0.10\,\operatorname{minmax}(U_i, \mathbf{U}) + 0.10\,\operatorname{minmax}(\Delta\text{WR}_i, \Delta\mathbf{WR})\bigr)\Bigr)$$

Eligible wallets are sorted by descending `rankingScore` (breaking ties by descending $R_{30,i}$) and assigned $\text{rank} = 1, \dots, M$.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Render the ranked table from `data.skillAnalysis.findings[0].rows[]` (`rank`, `wallet`, `pnl30`, `wr30`, `wr7`, `unique`, `rankingScore`).
- List any unranked wallets (`rank: null`) separately with their missing metric reason (`Incomplete comparison inputs`), never dropping them silently or assigning score `0`.
- State the accounting `--pnl-method` (`wac` or `net_cash`) and emphasize that `rankingScore` is relative to this supplied list only.
- Report `meta.coverage`, `meta.retrievedAt`, and `meta.cu` ($90N$ CU).

### Display template

Use this fixed section order:
1. **Leaderboard summary**: unique wallet count $N$, ranked count $M$, unranked count $N - M$, accounting method, and `meta.retrievedAt`.
2. **Ranked wallets table**: `Rank`, `Wallet`, `30d Realized PnL`, `30d Win Rate`, `7d Win Rate`, `30d Unique Tokens`, `Relative Score`.
3. **Unranked wallets** *(omit if all $N$ wallets were eligible)*: wallet address, observed partial fields, and why it could not be ranked.
4. **Coverage and CU footer**: cohort-relative score caveat, `meta.coverage`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-smart-money-leaderboard --wallets FtFtF8iamFC3gCv5VYUTBd1G4r1XEc1TbcHyuy6hkJPQ,4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M --short --max-cu 300
```

```text
Leaderboard of supplied wallets (7d / 30d)
#  wallet                                  30d PnL    30d win rate   7d win rate   score
1  FtFtF8iamFC3gCv5VYUTBd1G4r1XEc1TbcHyuy6hkJPQ +$31.07K    85.6%      81.6%        90.5
2  4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M -$17.04K    42.0%      48.2%        57.0
3  HTE2Wriii7AWJpBcUiEmBHndotMMQdtqpHJ1LHwetXT1   -$134.18K   37.1%      15.8%        34.9
4  bpfe9tJukfJWf4M8SPVR1kzby6NCfH45zA87vbYgtG5 -$168.03K   39.2%      41.9%        34.7
```

**How to read this output**: Among 4 supplied wallets, FtFt...kJPQ ranked #1 (`90.5`) as the only wallet with positive 30d realized PnL (+$31.07K) and an 85.6% 30d win rate, while #2 (`4aWg...sH4M`, score `57.0`) still lost -$17.04K over 30d. Being #1 or #2 on a relative leaderboard only means 'best of the supplied list,' never 'profitable to copy'; follow up on #1 with `skill-wallet-score` to check unrealized-loss drag.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Supply 1 to 10 comma-separated Solana addresses in `--wallets W1,W2,...` (no spaces around commas).
- Always inspect absolute `pnl30` (and unrealized PnL in `data.metrics`) before recommending the #1 ranked wallet: every wallet in a weak list can have negative dollar PnL.

### What this result does not prove

- Rank #1 does not prove the wallet is profitable overall (all supplied wallets may have lost money, or open unrealized losses may exceed `pnl30`).
- `rankingScore` cannot be compared between two separate runs with different `--wallets` lists.
- `rankingScore` does not penalize single-trade profit concentration or open unrealized bagholding (check `skill-wallet-score` for those penalties).
- Win rate counts closed tokens equally regardless of dollar bet size.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Compares 1-10 wallets you supply; doesn't find top wallets
- Ranks within your list only; 90 CU per wallet

### Execution notes

- Accepts 1–10 explicitly supplied Solana wallets, deduplicated before calls. This is a relative comparison of that list, not discovery of all top wallets.
- Ranking requires matching 7d/30d duration-only summaries and complete comparison metrics; missing inputs remain unranked. Per-token evidence is one page of up to 100 rows per wallet by default.
- Higher PnL improves relative rank, but the score is not absolute alpha or copy-trading ROI. Scores can change when the comparison set changes.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` on `--wallets`: requires 1 to 10 valid 32-byte Solana Base58 wallet addresses separated by commas.
- Partial result (`Incomplete comparison: <wallet>`, exit code `5`): occurs when at least one supplied wallet had zero closed trades in `7d` (for example a dormant swing trader) or `30d`; read stdout JSON to get the ranked peers.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-smart-wallets` | Generate a shortlist of candidate trader addresses from Birdeye's smart-money token feed first. |
| `skill-wallet-score` | Run an absolute 0-100 Alpha audit (including unrealized-loss penalties and 90d caps) on the top-ranked candidate. |
| `skill-wallet-style` | Check whether the top-ranked candidate is a human-followable trader or a 10,000-trade/day `Machine` bot. |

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

With default options and a sample input (`--wallets 4mwReoK1x668B6KuuSAbGm2tUQULSTHGgTpCa2jUMXtD,3aLF8VXyUbEPSFyqSoQrsq6TdgKXgLmwJprE2yTfdNA2`) this skill makes **6 requests** for an estimated **180 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 2 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 3 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |
| 4 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 5 | `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | 30 | Standard |
| 6 | `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | 30 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
