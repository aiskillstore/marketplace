---
name: skill-launchpad-trending
description: "Scan Solana launchpad tokens (Pump.fun, Moonshot, Raydium LaunchLab and Meteora DBC) by launch stage or bonding-curve progress, filtered by liquidity, returning progress, creator, liquidity and trading activity."
---

<!-- Generated from src/workflows/skill-launchpad-trending/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Launchpad Trending

Queries Birdeye's Meme Token List (/defi/v3/token/meme/list) or New Listings (/defi/v2/tokens/new_listing) according to launch lifecycle stage, then optionally enriches up to 5 candidates via Meme Detail (/defi/v3/token/meme/detail/single).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-launchpad-trending`
- **Supported chains**: `solana`

## Concept and core capabilities

Separate four distinct Solana launch events that users frequently conflate: `newly-created` (ungraduated bonding-curve tokens created in the window), `near-graduation` (ungraduated tokens above an explicit `--min-progress` bonding-curve percentage), `graduated` (bonding curve completed in the window), and `newly-listed` (liquidity recently added on DEXs via `/defi/v2/tokens/new_listing`). Core mode scans one launch page (25 to 30 CU). Full mode hydrates 1 to 5 top candidates with creator and pool metadata (+15 CU per token). Bonding-curve progress is a lifecycle metric, never a safety score.

### Core capabilities

- Scan Pump.fun, Moonshot, Raydium LaunchLab and Meteora DBC launches individually or together
- Separate four distinct lifecycle stages: newly-created, near-graduation, graduated and newly-listed
- Rank meme-feed stages by 24h volume, liquidity, market cap, creation time, graduation time or bonding-curve progress
- Require an explicit --min-progress threshold for near-graduation instead of guessing a cutoff
- Enrich 1 to 5 top candidates with creator and pool launch metadata in full depth

## When to use and not for

### Use when

- "Which Pump.fun tokens are above 80% bonding-curve progress right now?"
- "Show Solana launchpad tokens that graduated in the last 24 hours, ranked by 24h volume."
- "List newly created Raydium LaunchLab or Meteora DBC tokens with at least $10,000 liquidity."
- "What tokens were newly listed on Solana DEXs today, and who created the top 3?"

### Disambiguation

If the user asks for 'tokens nearing graduation' without specifying a progress cutoff, ask: 'What minimum bonding-curve progress percentage (`--min-progress`, for example `80`) should I filter for?'

### Not for

- General market volume or Birdeye trending rank across established tokens: use `skill-trending-list`.
- Screening surging tokens with risk exclusions across Solana and EVM chains: use `skill-price-surge`.
- Checking whether a launchpad token's mint/freeze authority is active: use `skill-token-security` or `skill-token-dd-score`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-launchpad-trending --source pump_dot_fun --stage near-graduation --min-progress 80 --scan-limit 10 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--source` | No | `all` | all \| pump_dot_fun \| moonshot \| raydium_launchlab \| meteora_dynamic_bonding_curve |
| `--stage` | No | `newly-created` | newly-listed \| newly-created \| near-graduation \| graduated |
| `--min-progress` | No | None | number, > 0, < 100; required when --stage near-graduation |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50 |
| `--launch-sort` | No | `volume_24h_usd` | volume_24h_usd \| liquidity \| market_cap \| creation_time \| graduated_time \| progress_percent |
| `--min-liquidity` | No | None | number, >= 0 |
| `--depth` | No | `core` | core \| full |
| `--limit` | No | `3` | integer, >= 1, <= 5 |
| `--from` | No | --to minus 1 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1A · `candidates` | `market.meme-list` (`GET /defi/v3/token/meme/list`) | CLI flags (`--source`, `--stage`, `--min-progress`, `--min-liquidity`, `--launch-sort`, `--from/--to`, `--scan-limit`) | Up to 50 launchpad rows with price, market cap, liquidity, 24h volume, and `meme_info` (source, progress, graduated, timestamps) | `Launch candidates` table; Step 2 selector | `core` & `full` (all stages except `newly-listed`) | 30 |
| 1B · `candidates` | `market.new-listings` (`GET /defi/v2/tokens/new_listing`) | CLI flags (`--to`, `--scan-limit` capped at 20) + local `liquidityAddedAt` filter | Up to 20 recent DEX listing rows filtered to `from <= liquidityAddedAt <= to` | `Launch candidates` table; Step 2 selector | `core` & `full` (`--stage newly-listed` only) | 25 |
| 2 · `launch-detail` | `token.meme-detail` (`GET /defi/v3/token/meme/detail/single`) | First `limit` (1..5, default 3) eligible tokens from `candidates` | Per-token `creator`, `pool`, `source`, `progress_percent`, and graduation metadata | `Selected launch metadata` table | `full` (`--depth full`) | 15 × k (default 45) |

- **Total CU by mode**: Core: 30 CU (meme stages) or 25 CU (`newly-listed`). Full (default `limit=3`): 75 CU (meme stages) or 70 CU (`newly-listed`); max `limit=5` is 105 CU (100 CU for `newly-listed`).
- **Stop rule**: Core depth (`--depth core`, default) stops after Step 1 (`candidates`). Full depth enriches up to `--limit` (default 3, max 5) candidates.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `core` (default, meme stages) | 1 | 30 CU | Ranked launchpad candidates with `meme_info` progress, venue, liquidity, and 24h volume. |
| `core` (`--stage newly-listed`) | 1 | 25 CU | Up to 20 newly listed tokens filtered to `[from, to]` in provider listing order. |
| `full` (`--depth full`, default `--limit 3`) | Up to 4 (1 + 3) | 75 CU (70 CU for `newly-listed`) | Adds per-token `creator` wallet and `pool` address for the top `k` candidates (+15 CU per token, `k` in 1..5). |

### Mode by step matrix

| Step | `core` (default) | `full` (`--depth full`) | Consequence when skipped |
| --- | :---: | :---: | --- |
| `candidates` (`meme-list` or `new-listings`) | ✅ | ✅ | Always runs; selects the primary launch feed. |
| `launch-detail` (`token.meme-detail`) | - | ✅ | `Selected launch metadata` table (`creator` wallet and dedicated `pool` detail) is omitted. |

### Cost and budget

Total planned CU is $C_{\text{feed}} + 15k$ in `full` mode ($C_{\text{feed}} = 30$ for meme stages, $25$ for `newly-listed`, $k = \texttt{limit} \in [1, 5]$). If fewer than $k$ candidates survive stage/time filtering, unused detail calls are not sent.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-launchpad-trending --source pump_dot_fun --stage near-graduation --min-progress 80 --scan-limit 10 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-launchpad-trending --source pump_dot_fun --stage near-graduation --min-progress 80 --scan-limit 10 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-launchpad-trending --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Deterministic Lifecycle Stage and Filter Mapping**

Stage selection maps directly to deterministic upstream and host filters over window $[t_{\text{from}}, t_{\text{to}}]$ (default last 24 hours):

| `--stage` | Endpoint | Lifecycle filter applied | Required / forbidden flags |
| --- | --- | --- | --- |
| `newly-created` (default) | `market.meme-list` | $\texttt{graduated} = \text{false}$, $t_{\text{from}} \le \texttt{creation\_time} \le t_{\text{to}}$ | Supports `--source`, `--min-liquidity`, `--launch-sort` |
| `near-graduation` | `market.meme-list` | $\texttt{graduated} = \text{false}$, $\texttt{progress\_percent} \ge P_{\min}$, creation time in $[t_{\text{from}}, t_{\text{to}}]$ | **Requires** `--min-progress` $P_{\min} \in (0, 100)$ |
| `graduated` | `market.meme-list` | $\texttt{graduated} = \text{true}$, $t_{\text{from}} \le \texttt{graduated\_time} \le t_{\text{to}}$ | Supports `--source`, `--min-liquidity`, `--launch-sort` |
| `newly-listed` | `market.new-listings` | Host filter: $t_{\text{from}} \le \texttt{liquidityAddedAt} \le t_{\text{to}}$ | **Requires** `--source all` and **no** `--min-liquidity` |

Passing security policy flags (`--exclude-freezeable`, `--max-top10-pct`) is rejected at preflight so launchpad discovery never silently implies contract screening.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `summary.requestedStage`, `summary.ranking`, `summary.observedCandidates`, and `summary.fetchedRows` from `data.skillAnalysis.findings[0].summary`.
- Render the `Launch candidates` table (`rank`, `symbol`, `address`, `source`, `liquidityUsd`, `volume24hUsd`, `progressPct`, `graduated`, `createdAt`).
- When `--depth full` ran, include `Selected launch metadata` (`creator`, `pool`, `progress_percent`).
- Note pagination truncation if `pagination[].hasMore === true`, plus `meta.coverage`, `data.missing`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Launch scan summary**: stage, launchpad source filter, window `[from, to]`, sort basis, and candidate count.
2. **Launch candidates table**: ranked rows with venue, bonding-curve progress `%`, graduation flag, 24h USD volume, and USD liquidity.
3. **Selected launch metadata** *(omit when `--depth core`)*: creator wallet and pool address for the enriched top candidates.
4. **Coverage and CU footer**: pagination (`hasMore`), `missing` items, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-launchpad-trending --source pump_dot_fun --stage near-graduation --min-progress 80 --scan-limit 10 --short --max-cu 300
```

```text
Newly created launchpad tokens, ranked by 24h volume
#  token   source       progress   24h volume   liquidity
1  AI      LaunchLab        2.5%     $373.02K     $23.74K
2  Ansem   Pump.fun        36.7%     $296.85K      $1.27K
3  CAPY    Pump.fun         3.6%     $261.47K         $79
4  PONSFUN Pump.fun        61.5%     $251.20K      $2.15K
5  Willow  Pump.fun        18.7%     $222.41K        $490
```

**How to read this output**: Candidates are ranked by 24h USD volume within one fetched meme-list page. Bonding-curve progress (such as 61.5% on Pump.fun) measures curve fill only and provides zero protection against creator dumps or post-graduation liquidity drains.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never label a `newly-listed` DEX token as `newly-created`, or treat `progressPct` as a risk/quality score.
- Read launchpad fields from `Launch candidates` (`meme_info`), leaving `progressPct` and `source` as `unknown` when absent on `newly-listed` rows.

### What this result does not prove

- High bonding-curve progress (even 99%) does not guarantee graduation will complete or that post-graduation price will hold.
- Presence on a launchpad feed does not establish contract safety, non-bundled supply, or honest creator behavior.
- One page of up to 50 rows (`hasMore: true`) is a bounded sample, not every launch in the requested time window.
- `newly-listed` timestamps (`liquidityAddedAt`) do not prove when the token mint was originally created.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 50 tokens per run (20 for newly listed)
- Created, listed and graduated are separate stages
- Launch progress is not a safety signal

### Execution notes

- One launch page, up to 50 rows; newly-listed allows up to 20. Full enriches at most 1–5 tokens. No security score is inferred from launch progress.
- Newly listed, newly created and graduated are different events. Newly-listed keeps provider order; other stages use launch-sort. Source coverage is provider-specific.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`near-graduation requires minProgress`): supply `--min-progress <1..99>` (e.g. `--min-progress 80`).
- `INVALID_INPUT` (`newly-listed requires source all and no minLiquidity`): omit `--source` and `--min-liquidity`, or use `--stage newly-created`.
- `INVALID_INPUT` (`Launchpad discovery does not run security checks`): follow up on selected mints with `skill-token-security` or `skill-token-dd-score`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-token-security` | Check mint/freeze authorities and creator holdings on a shortlisted launchpad token (30 CU). |
| `skill-top-holder-analysis` | Check top-10 wallet concentration plus sniper/bundler/dev cohort holdings on a launchpad token. |
| `skill-token-dd-score` | Compute a full 0-100 five-pillar due-diligence score before trading a graduated token. |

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

With default options this skill makes **1 request** for an estimated **30 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `market.meme-list` | `GET /defi/v3/token/meme/list` | 30 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
