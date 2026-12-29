---
name: skill-smart-wallets
description: "Discover smart-money wallets on Solana from the top traders of Birdeye's smart-money tokens, returning a deduplicated shortlist across fast, standard or deep scan modes."
---

<!-- Generated from src/workflows/skill-smart-wallets/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Wallets

Fetches Birdeye's 1d Smart Money token list (/smart-money/v1/token/list), collects 30d top traders (/defi/v2/tokens/top_traders) across 1 to 5 selected tokens to build a deduplicated wallet shortlist, and optionally hydrates shortlisted wallets with 30d PnL summaries, current holdings, and per-token PnL.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-smart-wallets`
- **Supported chains**: `solana`

## Concept and core capabilities

Bridge token-centric smart-money feeds into a concrete shortlist of Solana trader wallets. Birdeye's `/smart-money/v1/token/list` ranks tokens, not wallets; this skill takes up to 20 smart-money tokens (Step 1, 20 CU), queries the top 10 traders over 30d on the first `k = limit` (1..5, default 3) tokens (Step 2, $30k$ CU), and deduplicates wallet addresses in provider order. `fast` mode stops there (110 CU at `limit=3`). `standard` adds each shortlisted wallet's true 30d `duration_only` PnL summary (+$30k$ CU), and `deep` adds current holdings and per-token PnL pages (+$60k$ CU). Token-level trader PnL from Step 2 is never summed across tokens.

### Core capabilities

- Seed discovery from up to 20 tokens on Birdeye's 1d smart-money token list
- Fetch 30d top traders for 1 to 5 selected tokens and deduplicate wallet addresses in provider order
- Add 30d wallet-wide PnL summaries in standard mode and current holdings plus per-token PnL in deep mode
- Keep token-scoped trader PnL separate and never sum overlapping token results into wallet-wide PnL

## When to use and not for

### Use when

- "Find active wallets trading the Solana tokens that smart money is buying today."
- "Discover 3 smart-money candidate wallets and show their 30d wallet-wide PnL."
- "Run a deep smart-wallet discovery scan and show what each shortlisted wallet holds."
- "Seed a watchlist of Solana trader addresses from today's smart-money token flow."

### Disambiguation

If the user already has a token address or wallet address in mind, ask: 'Do you want to discover new wallets across the market (`skill-smart-wallets`), see smart traders holding one specific token (`skill-smart-money-holders`), or profile a known wallet (`skill-smart-money-profile`)?'

### Not for

- Checking which smart traders currently hold one specific token mint: use `skill-smart-money-holders`.
- Profiling one known wallet's PnL, swaps, and net-worth curve: use `skill-smart-money-profile` or `skill-wallet-analysis`.
- Ranking a user-supplied list of 1 to 10 wallet addresses: use `skill-smart-money-leaderboard`.
- Scoring a single wallet 0-100 on alpha sustainability: use `skill-wallet-score`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-smart-wallets --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--skill-depth` | No | `fast` | fast \| standard \| deep |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50 |
| `--limit` | No | `3` | integer, >= 1, <= 5 |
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
| 1 · `smart-tokens` | `market.smart-money` (`GET /smart-money/v1/token/list`) | CLI flag `--scan-limit` (capped at 20, `interval: "1d"`) | Up to 20 tokens ranked by 1d smart-money activity (`smart_traders_no` desc) | Step 2 token selector (`take = limit`, default 3) | `fast`, `standard`, `deep` | 20 |
| 2 · `traders` | `token.top-traders` (`GET /defi/v2/tokens/top_traders`) | First `k = limit` (1..5) Solana tokens from `smart-tokens` | Up to 10 top traders (`30d`, sorted by `realized_pnl` desc) per token -> deduplicated wallet shortlist | `wallet-discovery` finding; Steps 3-5 wallet selector (`take = limit`) | `fast`, `standard`, `deep` | 30 × k (default 90) |
| 3 · `pnl` | `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`) | First `m <= limit` deduplicated wallets from `traders` | 30d wallet-wide realized/unrealized PnL, win rate, and trade counts (`duration_only`) | Wallet-level PnL metrics in `data.metrics` / `data.sources` | `standard` & `deep` | 30 × m (default 90) |
| 4 · `holdings` | `portfolio.holdings` (`GET /wallet/v2/current-net-worth`) | First `m <= limit` deduplicated wallets from `traders` | Up to 100 current token holdings and USD net worth per wallet | Portfolio exposure metrics in `data.sources` | `deep` | 30 × m (default 90) |
| 5 · `pnl-details` | `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`) | First `m <= limit` deduplicated wallets from `traders` | Up to 100 per-token PnL rows over `--duration` (default `30d`) per wallet | Per-position PnL evidence in `data.sources` | `deep` | 30 × m (default 90) |

- **Total CU by mode**: At default `--limit 3`: Fast = 110 CU (4 calls), Standard = 200 CU (7 calls), Deep = 380 CU (13 calls). At max `--limit 5`: Fast = 170 CU, Standard = 320 CU, Deep = 620 CU.
- **Stop rule**: `fast` mode (default `--skill-depth fast`) stops after Step 2 (`traders`). `standard` stops after Step 3 (`pnl`). `deep` runs all 5 steps.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `fast` (`--skill-depth fast`, default) | 1 + k (4 at k=3) | 20 + 30k CU (110 CU at k=3) | Deduplicated wallet shortlist + which smart-money tokens each wallet actively traded. |
| `standard` (`--skill-depth standard`) | 1 + 2k (7 at k=3) | 20 + 60k CU (200 CU at k=3) | Adds wallet-wide 30d `duration_only` PnL summary and win rate per shortlisted wallet. |
| `deep` (`--skill-depth deep`) | 1 + 4k (13 at k=3) | 20 + 120k CU (380 CU at k=3) | Adds current portfolio holdings (up to 100 assets) and per-token PnL breakdown (up to 100 positions). |

### Mode by step matrix

| Step | `fast` (default) | `standard` | `deep` | Consequence when skipped |
| --- | :---: | :---: | :---: | --- |
| `smart-tokens` (`market.smart-money`) | ✅ | ✅ | ✅ | Always runs; seeds token candidates. |
| `traders` (`token.top-traders`) | ✅ | ✅ | ✅ | Always runs; extracts and deduplicates candidate wallets. |
| `pnl` (`portfolio.pnl-summary`) | - | ✅ | ✅ | No wallet-wide PnL or win rate is available (only token-specific trader activity). |
| `holdings` (`portfolio.holdings`) | - | - | ✅ | Current token balances and net worth are omitted. |
| `pnl-details` (`portfolio.pnl-details`) | - | - | ✅ | Per-token PnL contribution breakdown across the wallet is omitted. |

### Cost and budget

Total upper-bound CU for `--limit k` ($k \in [1, 5]$): $20 + 30k$ (`fast`), $20 + 60k$ (`standard`), or $20 + 120k$ (`deep`). Use `--skill-depth fast` first (110 CU) when screening candidates, then run `skill-wallet-score` or `skill-smart-money-leaderboard` only on wallets worth investigating.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-smart-wallets --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-smart-wallets --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-smart-wallets --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Ordered Two-Stage Selection and Deduplication**

Wallet discovery applies deterministic bounded fan-out without summing incompatible PnL scopes:

1. **Token selection**: from up to $\min(\texttt{scanLimit}, 20)$ rows of `/smart-money/v1/token/list` (`1d`), take the first $k = \texttt{limit}$ unique valid Solana mints in provider order.
2. **Wallet deduplication**: iterate through the fetched `30d` `top_traders` pages in token order, extract wallet key $w = \texttt{owner} \ ?? \ \texttt{wallet\_address}$, record every seed token $t$ where $w$ appeared, and shortlist the first $m = \min(|\mathcal{W}_{\text{unique}}|, k)$ unique wallets:
   $$\mathcal{S}_{\text{wallets}} = \operatorname{take}_k\!\Bigl(\operatorname{dedup}_{\text{order}}\{w \in \text{traders}(t_1) \Vert \dots \Vert \text{traders}(t_k)\}\Bigr)$$
3. **Scope isolation**: token-scoped trader PnL $\Pi_{w,t}$ is never summed across $t \in \{t_1, \dots, t_k\}$; wallet-wide 30d PnL comes exclusively from Step 3 `portfolio.pnl-summary` (`standard` / `deep`).

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `observedWallets` (unique traders seen across sampled token pages) and shortlisted wallet count (`wallets.length`) from `data.skillAnalysis.findings[0]`.
- List each shortlisted `wallet` alongside the smart-money `tokens` where it appeared as a 30d top trader.
- In `standard` or `deep` mode, report each shortlisted wallet's 30d realized/unrealized PnL and win rate (`pnl_method` and `duration_only` scope) from `data.sources`.
- In `deep` mode, summarize top current holdings and notable per-token PnL contributors; in `fast` mode, state explicitly that wallet-wide PnL was not fetched.
- Report `data.selections`, `meta.coverage`, `data.missing`, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Discovery summary**: `skillDepth` (`fast` / `standard` / `deep`), seed tokens inspected, `observedWallets` seen, and shortlisted count.
2. **Shortlisted wallets table**: `Wallet`, `Matched Smart-Money Tokens`, and *(in `standard` / `deep` only)* `30d Realized PnL`, `30d Unrealized PnL`, `30d Win Rate`.
3. **Deep portfolio & position highlights** *(omit unless `--skill-depth deep`)*: top current holdings and largest 30d token winners/losers per wallet.
4. **Coverage and CU footer**: `data.missing`, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-smart-wallets --short --max-cu 300
```

```text
Smart-money tokens -> top traders: 28 wallets seen, 3 shortlisted
A9PzVmoBvTMLSh8VcaPQfYc3qwH63pmLuMxRmWraqGYk · top trader of DJT, MSFTx
4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M · top trader of DJT
bpfe9tJukfJWf4M8SPVR1kzby6NCfH45zA87vbYgtG5 · top trader of DJT
Standard mode adds 30d PnL per wallet; deep adds holdings
```

**How to read this output**: Twenty-eight unique trader wallets were observed across the top 3 smart-money tokens, yielding 3 deduplicated candidates in provider order (`fast` mode, 110 CU). Re-run with `--skill-depth standard` or pass the 3 addresses to `skill-smart-money-leaderboard` before ranking their overall wallet profitability.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never call every shortlisted wallet a Birdeye-labeled 'smart money' wallet: they are top 30d traders of tokens currently on Birdeye's smart-money token list.
- Never sum a wallet's per-token trader PnL across two seed tokens into a wallet total.

### What this result does not prove

- Appearing as a top trader on a smart-money token does not prove the wallet itself carries Birdeye's `smart_trader` label or is profitable across its entire portfolio.
- Provider-order deduplication across 1 to 5 tokens is a discovery sample, not a chain-wide leaderboard of Solana's most profitable wallets.
- Past 30d realized PnL on meme or smart-money tokens does not predict copy-trading returns after latency and slippage.
- Holdings and position pages in `deep` mode are bounded to 100 rows per wallet, not a complete historical census.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Shortlists up to 5 wallets from top traders of smart-money tokens
- Not a complete wallet leaderboard
- Wallet PnL needs standard or deep mode

### Execution notes

- Default discovery takes at most 20 smart-money tokens from a 1d page, then ten 30d top traders for each of 1–5 selected tokens. It deduplicates at most 1–5 wallets in provider order; this is not a complete wallet leaderboard.
- Fast mode has no wallet-wide PnL evidence; standard adds 30d PnL and deep adds holdings and a per-token PnL page. Token-scoped trader PnL cannot be summed into wallet-wide PnL or win rate.
- Provider labels may be incomplete and do not establish future performance. Holdings and positions are paginated samples; no copy-trade return is calculated.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `No eligible subjects in the fetched source pages`: Step 1 returned no tokens (or `--min-liquidity` excluded all rows), skipping Steps 2-5 with exit code `5`.
- `CU_BUDGET_EXCEEDED` in `deep` mode (`380` to `620` CU): lower `--limit` (e.g. `--limit 2`) or switch to `--skill-depth standard` / `fast`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-smart-money-leaderboard` | Rank the discovered wallets side by side on 7d/30d PnL percentile and win rate. |
| `skill-wallet-score` | Compute a 0-100 four-component alpha score (30d/90d sustainability) on one shortlisted wallet. |
| `skill-smart-money-holders` | Inspect `smart_trader`-labeled wallets currently holding one specific token. |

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

With default options this skill makes **4 requests** for an estimated **110 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `market.smart-money` | `GET /smart-money/v1/token/list` | 20 | Lite |
| 2 | `token.top-traders` | `GET /defi/v2/tokens/top_traders` | 30 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
