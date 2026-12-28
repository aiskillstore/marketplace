---
name: skill-trending-list
description: "Rank trending Solana tokens by trending rank, volume or liquidity over 1h, 4h or 24h, returning price, price and volume change, market cap, FDV and liquidity."
---

<!-- Generated from src/workflows/skill-trending-list/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Trending

Fetches one bounded page of ranked Solana tokens from either Birdeye Token List V3 (/defi/v3/token/list) or the native Trending feed (/defi/token_trending), validating source-specific sort and platform constraints before dispatch.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-trending-list`
- **Supported chains**: `solana`

## Concept and core capabilities

Turn a broad 'what is active on Solana right now?' question into a deterministic single-page ranking over 1h, 4h, or 24h. The planner routes platform-filtered or metric-sorted queries to Token List V3 (50 CU) and rank-ordered trending queries to the native Trending endpoint (30 CU). Incompatible combinations (such as `--platform` with `trending`, or `--sort-by rank` with `v3-list`) fail preflight at 0 CU rather than silently dropping filters. Missing valuation fields stay `null`, and no contract safety check is implied by a high rank.

### Core capabilities

- Rank up to 50 Solana tokens by 1h, 4h or 24h volume, liquidity, market cap, holders or trade count
- Filter Token List V3 results to a single launch platform such as pump.fun
- Switch to Birdeye's native trending feed (--list-source trending) to match Birdeye's trending rank
- Reject incompatible source and sort combinations during preflight before spending CU
- Return price, volume change, market cap, FDV and liquidity in a single 30 or 50 CU call

## When to use and not for

### Use when

- "Show me the top 20 Solana tokens by 24h USD volume."
- "Which pump.fun tokens have the highest liquidity on Solana right now?"
- "List Birdeye's native trending Solana tokens over the last 4 hours."
- "Rank active Solana tokens by 1h trade count to build a watchlist."

### Disambiguation

If the user asks for 'trending tokens' without stating whether they want Birdeye's trending rank or raw volume/momentum filtering with risk exclusions, ask: 'Do you want an unfiltered Solana ranking (`skill-trending-list`) or a momentum screen with risk exclusions (`skill-price-surge`)?'

### Not for

- Screening price surges within a market-cap band or auto-excluding honeypot/wash-trade risks: use `skill-price-surge`.
- Scanning bonding-curve progress or graduation stages across launchpads: use `skill-launchpad-trending`.
- Discovering profitable trader wallets from smart-money activity: use `skill-smart-wallets`.
- Auditing or scoring a specific token's contract and holder safety: use `skill-token-dd-score` or `skill-token-security`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-trending-list --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--list-source` | No | `v3-list` | v3-list \| trending |
| `--sort-by` | No | `volume` | volume \| liquidity \| market_cap \| holder \| trade_count \| rank |
| `--platform` | No | None | Text |
| `--interval` | No | `24h` | 1h \| 4h \| 24h |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50 |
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
| 1A · `tokens` | `market.token-list` (`GET /defi/v3/token/list`) | CLI flags (`--interval`, `--sort-by`, `--platform`, `--scan-limit`) | Up to 50 ranked tokens with price, market cap, FDV, liquidity, holders, and interval volume/trades | `data.sources[0]`, `data.metrics` | `--list-source v3-list` (default) | 50 |
| 1B · `trending` | `market.trending` (`GET /defi/token_trending`) | CLI flags (`--interval`, `--sort-by`, `--scan-limit`) | Up to 50 tokens ordered by Birdeye native trending rank, volumeUSD, or liquidity | `data.sources[0]`, `data.metrics` | `--list-source trending` | 30 |

- **Total CU by mode**: 50 CU (`v3-list`, default) or 30 CU (`trending`) before retries.
- **Stop rule**: Exactly one step runs per invocation (`tokens` in `v3-list` mode or `trending` in `trending` mode), stopping after 1 API call.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `v3-list` (default) | 1 | 50 CU | Market-metric sorting (`volume`, `liquidity`, `market_cap`, `holder`, `trade_count`) and optional `--platform` filter. |
| `trending` (`--list-source trending`) | 1 | 30 CU | Birdeye native trending ranking (`rank`, `volume`, or `liquidity`); saves 20 CU when platform filtering is not needed. |

### Mode by step matrix

| Step | `v3-list` (default) | `trending` | Consequence when skipped |
| --- | :---: | :---: | --- |
| `tokens` (`market.token-list`) | ✅ | - | `--platform`, `market_cap`, `holder`, and `trade_count` sorts are unavailable. |
| `trending` (`market.trending`) | - | ✅ | Birdeye's native trending `rank` order is unavailable (`--sort-by rank` fails validation). |

### Cost and budget

Single-call upper bound is 50 CU (`v3-list`) or 30 CU (`trending`). When chaining discovery into per-token due diligence, group commands under one shared ledger cap with `birdeye-cli workflow create --label scan --max-cu 300 --short` and pass `--workflow <ID>`.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-trending-list --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-trending-list --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-trending-list --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Deterministic Source Routing and Ranking**

The skill emits no synthetic score; it enforces source-sort compatibility and maps CLI sort keys to the exact provider wire fields for interval $I \in \{\text{1h}, \text{4h}, \text{24h}\}$:

- **`v3-list` wire sort mapping**:
  $$\text{sort\_by}_{\text{wire}} = \begin{cases} \texttt{volume\_}I\texttt{\_usd} & \text{if } \texttt{sortBy} = \texttt{volume} \\ \texttt{trade\_}I\texttt{\_count} & \text{if } \texttt{sortBy} = \texttt{trade\_count} \\ \texttt{sortBy} & \text{if } \texttt{sortBy} \in \{\texttt{liquidity}, \texttt{market\_cap}, \texttt{holder}\} \end{cases}$$
- **`trending` wire sort mapping**: `volume` maps to `volumeUSD` (descending), `liquidity` to `liquidity` (descending), and `rank` to `rank` (**ascending**, so rank $1$ appears first).
- **Hard validation rules** (exit code `2`, 0 CU):
  1. `listSource = "trending"` with `platform` set or `sortBy` $\notin \{\texttt{volume}, \texttt{liquidity}, \texttt{rank}\}$ is rejected.
  2. `listSource = "v3-list"` with `sortBy = "rank"` is rejected.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- State the ranking source (`v3-list` vs. `trending`), interval (`1h`, `4h`, or `24h`), sort criterion, optional `--platform`, and row count from `data.plan.input`.
- Present the top ranked tokens with `address`, `symbol`, `price`, interval volume (USD), `liquidity` (USD), and `market_cap` / `fdv` from `data.sources[0].data`.
- Flag any `null` market cap or liquidity fields explicitly rather than substituting `fdv` or `$0`.
- Report `meta.coverage`, `data.status`, `data.missing`, `meta.retrievedAt` (UTC), and `meta.cu`.

### Display template

Use this fixed section order:
1. **Scan header**: chain (`solana`), source (`v3-list` or `trending`), interval, sort field, platform filter (omit if unset), and `meta.retrievedAt`.
2. **Ranked token table**: `#`, `Symbol (Address)`, `Price (USD)`, `Interval Volume (USD)`, `Liquidity (USD)`, `Market Cap (USD)`.
3. **Coverage and CU footer**: fetched page size (and note if `--short` truncated source rows to 5), `data.missing` (omit list if empty), and `meta.cu` reservation.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-trending-list --short --max-cu 300
```

```text
Top Solana tokens by 24h volume
#  token   24h volume   liquidity   market cap
1  SOL         $2.74B      $5.86B     $57.20B
2  USDC        $1.34B      $8.38B      $8.76B
3  USDT      $177.24M    $167.49M      $3.84B
4  cbBTC     $101.21M     $30.22M    $236.20M
```

**How to read this output**: Ranks reflect 24h USD volume within one fetched Solana page. High volume on major assets or newly pumping tokens does not establish contract safety; run `skill-token-dd-score` or `skill-token-security` before acting on unfamiliar mints.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Always state whether the order comes from Birdeye's native trending rank (`trending`) or a raw market metric (`v3-list`).
- When `--short` is passed, `data.sources[0]` arrays are truncated to 5 preview items (`outputTruncation`); omit `--short` or inspect the saved SQLite run when the user asks for more than 5 rows.

### What this result does not prove

- A top ranking does not prove contract safety, renounced authorities, locked liquidity, or absence of honeypot taxes.
- One page of up to 50 tokens does not represent a complete census of all Solana tokens or all tokens on a launchpad.
- High 24h volume relative to current liquidity ($V_{24\text{h}} / L$) does not prove organic demand; wash trading can inflate volume.
- Point-in-time rank does not establish sustained multi-day momentum or executable swap depth.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 50 tokens per run; intervals 1h, 4h or 24h
- Platform filter works with the V3 token list only
- A ranking, not a risk screen

### Execution notes

- This skill remains Solana-only even though the underlying raw Token List V3 operation supports other chains.
- The default scan is one page of up to 50 tokens; per-step overrides remain bounded by the selected endpoint. Intervals are 1h, 4h or 24h. This ranking is not a market-wide scan or a risk screen.
- Platform filters require v3-list. Native trending permits volume, liquidity or rank; rank requires native trending. No per-token security or holder hydration is performed.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Native trending supports volume, liquidity or rank; platform requires v3-list`): remove `--platform` or switch `--list-source` to `v3-list`.
- `INVALID_INPUT` (`rank requires the native trending source`): pass `--list-source trending` when sorting by `--sort-by rank`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-price-surge` | User wants momentum screening across 5 chains with market-cap bounds and automatic risk exclusions. |
| `skill-launchpad-trending` | User wants Pump.fun, Moonshot, LaunchLab, or Meteora DBC tokens filtered by launch stage or bonding-curve progress. |
| `skill-token-dd-score` | User picks a candidate from the list and wants a 0-100 five-pillar risk score. |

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

With default options this skill makes **1 request** for an estimated **50 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `market.token-list` | `GET /defi/v3/token/list` | 50 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
