---
name: skill-price-surge
description: "Screen tokens surging in price over 1m to 30d on Solana, BSC, Base, Ethereum or Robinhood within a market-cap band, filtered by liquidity, volume and holders, and exclude rows with risk flags, with deeper rug and honeypot checks in advanced mode."
---

<!-- Generated from src/workflows/skill-price-surge/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Price Surge Screen

Scans one Token List V3 page across 5 supported chains for surging tokens within a market-cap band, applies deterministic first-pass risk exclusions, and in advanced mode hydrates up to min(top, limit) survivors with top-trader, Solana holder-cohort, and optional contract-security checks.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli price-surge`
- **Supported chains**: `solana`, `bsc`, `base`, `ethereum`, `robinhood`

## Concept and core capabilities

Filter raw price gainers down to candidates that survive auditable liquidity, wash-trade, and rug-risk rules. Pass 1 fetches 1 to 100 surging tokens (`market.token-list`, 50 CU) and immediately drops rows tripping six structural red flags (`stale_market_cap`, `no_liquidity`, `zero_holders_with_trades`, `thin_liquidity`, `honeypot_proxy`, `wash_trade_proxy`). In `advanced` mode, Pass 2 hydrates at most `min(top, limit)` Pass-1 survivors without backfilling dropped slots: it fetches top traders, Solana holder cohorts (unless `--no-holder-health` or non-Solana), and opt-in contract security (`--with-security`). Unknown security or KOL fields stay `null` rather than counting as passed checks, and `--no-auto-filter` retains flagged rows with `excluded: false` so every flag can be inspected.

### Core capabilities

- Screen surging tokens over 1m to 30d across Solana, BSC, Base, Ethereum and Robinhood
- Apply first-pass risk exclusions (stale market cap, zero or thin liquidity, honeypot proxy, wash-trade proxy) with explicit reasons
- Hydrate up to min(top, limit) first-pass survivors in advanced mode without unbounded backfill paging
- Evaluate optional contract security (honeypot, >=90% tax, unlocked LP with active authority, dev and top-10 caps)
- Preserve unknown security, LP-lock and KOL fields as null rather than treating missing data as safe
- Serve identical logic via CLI or POST /price-surge on the standalone birdeye-api process

## When to use and not for

### Use when

- "Find Solana tokens up at least 50% in the last 1h with market cap between $50K and $5M."
- "Screen Base or BSC 24h gainers and show why each risky token was excluded."
- "Run an advanced price-surge screen with security checks on the top 3 survivors under 320 CU."
- "Filter pump.fun surging tokens on Solana with dev holding <= 15% and top-10 <= 60%."

### Disambiguation

If the user asks to screen surging tokens with developer/top-10 caps or honeypot checks without specifying mode, ask: 'Evaluating dev/top-10 caps and honeypot flags requires `--mode advanced --with-security` (+60 to +90 CU per hydrated token); what `--top` count and `--max-cu` budget should I use?'

### Not for

- Unfiltered Solana volume or native Birdeye trending rankings without surge/risk filtering: use `skill-trending-list`.
- Bonding-curve progress or graduation stage discovery on Solana launchpads: use `skill-launchpad-trending`.
- Deep 0-100 five-pillar scoring and liquidity OHLC drawdown gating on one specific token: use `skill-token-dd-score`.
- Screening chains not supported by this implementation (such as Arbitrum): rejected with `UNSUPPORTED_CHAIN`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli price-surge --chain solana --interval 1h --min-market-cap 50000 --max-market-cap 5000000 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--chain` | No | `solana` | solana \| bsc \| base \| ethereum \| robinhood |
| `--interval` | No | `1h` | 1m \| 5m \| 30m \| 1h \| 2h \| 4h \| 8h \| 24h \| 7d \| 30d |
| `--mode` | No | `standard` | standard \| advanced |
| `--min-price-change` | No | `50` | number |
| `--min-market-cap` | No | None | number, >= 0 |
| `--max-market-cap` | No | None | number, >= 0 |
| `--min-liquidity` | No | `10000` | number, >= 0 |
| `--max-liquidity` | No | None | number, >= 0 |
| `--min-volume` | No | `5000` | number, >= 0 |
| `--min-trade-count` | No | None | integer, >= 0, <= 9007199254740991 |
| `--min-holders` | No | None | integer, >= 0, <= 9007199254740991 |
| `--platform` | No | None | Text |
| `--sort-by` | No | `price_change` | price_change \| volume \| market_cap \| liquidity \| trade_count \| holder |
| `--sort-type` | No | `desc` | asc \| desc |
| `--limit` | No | `10` | integer, >= 1, <= 100 |
| `--offset` | No | `0` | integer, >= 0, <= 10000 |
| `--top` | No | `10` | integer, >= 0, <= 100 |
| `--with-security` | No | `false` | Flag; requires --mode advanced |
| `--no-auto-filter` | No | `false` | Flag |
| `--no-holder-health` | No | `false` | Flag |
| `--max-liq-mcap-ratio` | No | `0.005` | number, >= 0; minimum liquidity / market cap despite legacy flag name |
| `--max-trades-per-wallet` | No | `150` | number, >= 0 |
| `--max-dev-hold-pct` | No | None | number, >= 0, <= 100 |
| `--max-top10-pct` | No | None | number, >= 0, <= 100 |
| `--min-kol-buyers` | No | None | integer, >= 0, <= 9007199254740991 |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `tokens` | `market.token-list` (`GET /defi/v3/token/list`) | CLI surge flags (`--chain`, `--interval`, market-cap/liquidity/volume floors, `--limit`) | 1..100 surging candidates + Pass-1 ratios (`liq_mcap_ratio`, `trades_per_wallet_24h`) and Pass-1 exclusions | First-pass survivors (`min(top, limit)`); `data.rows`, `data.dropped` | `standard` & `advanced` | 50 |
| 2 · `security` | `token.security` (`GET /defi/token_security`) | Up to `k = min(top, limit)` Pass-1 survivor addresses | Honeypot flag, transfer fee %, LP lock status, mint/freeze/metadata authorities, `dev_hold_pct`, `top10_holder_pct` | Pass-2 exclusions (`honeypot`, `honeypot_tax`, `rug_pull_risk`, caller caps) & warnings | `advanced` + `--with-security` | 30 × k |
| 3 · `top_traders` | `token.top-traders` (`GET /defi/v2/tokens/top_traders`) | Up to `k = min(top, limit)` Pass-1 survivor addresses | 10 top traders by volume (`30m` fallback for `1m`/`5m` screens) -> `profitable_wallet_ratio`, `kol_buyer_count` | `row.trader_sample`, `--min-kol-buyers` cap check | `advanced` (`top > 0`) | 30 × k |
| 4 · `holder_profile` | `token.holder-profile` (`GET /token/v1/holder-profile`) | Up to `k = min(top, limit)` Pass-1 survivor addresses (Solana only) | Labeled cohort counts and supply shares (`dev`, `sniper`, `bundler`, `smart_trader`, `kol`, `whales`) | `row.holder_tags` | `advanced` on `solana` (unless `--no-holder-health`) | 30 × k |

- **Total CU by mode**: Standard: 50 CU. Advanced ($k = \min(\text{top}, \text{limit})$): $50 + 60k$ CU (Solana default), $50 + 90k$ CU (Solana + `--with-security`), $50 + 30k$ CU (non-Solana or `--no-holder-health`), or $50 + 60k$ CU (non-Solana + `--with-security`).
- **Stop rule**: Standard mode (`--mode standard`, default) stops after Step 1 (`tokens`). Advanced mode hydrates at most `k = min(top, limit)` Pass-1 survivors and never backfills excluded rows.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `standard` (default) | 1 | 50 CU | Token List V3 scan + 6 Pass-1 structural risk filters. |
| `advanced` (Solana, default `top=10, limit=10`) | Up to 1 + 2k (21 at k=10) | 50 + 60k CU (650 CU at k=10) | Adds 10-wallet top-trader profitability/KOL sample + Solana holder-cohort shares. |
| `advanced --with-security` (Solana) | Up to 1 + 3k (31 at k=10) | 50 + 90k CU (950 CU at k=10; 320 CU at `--top 3`) | Adds contract security exclusions (`honeypot`, `>=90%` tax, `rug_pull_risk`) and evaluates `--max-dev-hold-pct` / `--max-top10-pct`. |
| `advanced` (EVM/Robinhood or `--no-holder-health`) | Up to 1 + k (or 1 + 2k with `--with-security`) | 50 + 30k CU (or 50 + 60k with `--with-security`) | Top-trader sample (+ optional contract security); Solana-only `holder_profile` is omitted. |

### Mode by step matrix

| Step | `standard` | `advanced` (Solana) | `advanced --with-security` (Solana) | `advanced` (Non-Solana / `--no-holder-health`) | Consequence when skipped |
| --- | :---: | :---: | :---: | :---: | --- |
| `tokens` (`market.token-list`) | ✅ | ✅ | ✅ | ✅ | Always runs; applies Pass-1 filters. |
| `security` (`token.security`) | - | - | ✅ (opt-in) | ✅ (if `--with-security`) | `security`, `dev_hold_pct`, and `top10_holder_pct` stay `null`; `--max-dev-hold-pct` and `--max-top10-pct` remain unevaluated. |
| `top_traders` (`token.top-traders`) | - | ✅ | ✅ | ✅ | `profitable_wallet_ratio` and `kol_buyer_count` stay `null`; `--min-kol-buyers` is unevaluated. |
| `holder_profile` (`token.holder-profile`) | - | ✅ | ✅ | - | `holder_tags` cohort breakdown stays `null`. |

### Cost and budget

Cap advanced enrichment cost deterministically with `--top 3` (for example, Solana advanced + security with `--top 3` reserves at most $50 + 90 \times 3 = 320$ CU). Actual CU spent is lower when Pass-1 exclusions leave fewer than `min(top, limit)` survivors. Also callable over HTTP via `POST /price-surge` on `birdeye-api` (see `references/internal-api.md`).

For standalone HTTP automation via `birdeye-api` (`POST /price-surge` with caller-supplied `X-API-KEY`), read [references/internal-api.md](references/internal-api.md). Terminal usage runs in-process and needs no background server.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli price-surge --chain solana --interval 1h --min-market-cap 50000 --max-market-cap 5000000 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli price-surge --chain solana --interval 1h --min-market-cap 50000 --max-market-cap 5000000 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli price-surge --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Two-Pass Risk-Exclusion and Flagging**

### Pass 1: Token-list structural exclusions (all modes)

Computed on every scanned row from `/defi/v3/token/list`:

$$R_{\text{liq/mcap}} = \frac{\text{liquidity}}{\text{market\_cap}}, \qquad R_{\text{tpw}} = \frac{\text{trade\_24h\_count}}{\text{unique\_wallet\_24h}}$$

| Exclusion flag | Trigger condition |
| --- | --- |
| `stale_market_cap` | $\text{market\_cap} > 1.01 \times \text{fdv}$ |
| `no_liquidity` | $\text{liquidity} \le 0$ |
| `zero_holders_with_trades` | $\text{holder} = 0 \text{ and } \text{trade\_interval\_count} > 0$ |
| `thin_liquidity` | $R_{\text{liq/mcap}} < \texttt{max\_liq\_mcap\_ratio}$ (default $0.005$, i.e. **minimum** $0.5\%$ liquidity/mcap despite legacy flag name) |
| `honeypot_proxy` | $\text{buy\_24h} \ge 20 \text{ and } \text{sell\_24h} = 0$ |
| `wash_trade_proxy` | $R_{\text{tpw}} > \texttt{max\_trades\_per\_wallet}$ (default $150$), or $\text{unique\_wallet\_24h} = 0 \text{ with } \text{trade\_24h\_count} > 0$ |

### Pass 2: Advanced hydration exclusions and warning flags

- **Auto-exclusions**: `honeypot` ($\texttt{isHoneypot} = \text{true}$), `honeypot_tax` ($\text{transfer\_fee\_\%} \ge 90\%$), `rug_pull_risk` ($\texttt{lp\_locked} = \text{false}$ **and** any of mint active, freeze active, or `mutableMetadata = true`), plus caller caps `dev_hold_over_limit`, `top10_over_limit`, `low_kol_buyers`.
- **Warning-only flags** (kept in `data.rows`): `high_transfer_tax` ($10\% \le \text{fee} < 90\%$), `high_dev_hold` ($\ge 10\%$), `top10_concentration` ($\ge 50\%$).
- With `--no-auto-filter`, all rows stay in `data.rows` with `excluded: false` while preserving `risk_flags` and `exclusion_reasons`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `data.chain` / `data.params`, `data.mcap_range`, `data.n_scanned`, `data.n_rows` (kept), `data.n_excluded`, `data.n_hydrated`, and `data.hydration_note`.
- List kept candidates from `data.rows[]` with `symbol`, `address`, `price_change_interval_pct`, `market_cap`, `volume_interval`, `liquidity`, `hydration_status`, `risk_flags`, and `missing_fields`.
- Summarize excluded tokens from `data.dropped[]` with each token's exact `reason` (`exclusion_reasons`).
- Call out any unevaluated caps from `data.scopeNotes` (for example `max_dev_hold_pct` without `--with-security`, or `1m`/`5m` screens using `30m` trader windows), plus `meta.coverage`, `data.missing`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Screen summary**: chain, interval, market-cap band, mode, counts (`n_scanned`, `n_rows`, `n_excluded`, `n_hydrated`), and `hydration_note`.
2. **Kept candidates table**: `#`, `Symbol (Address)`, `Interval %`, `Market Cap`, `Interval Vol`, `Liquidity`, `Hydration / Flags`. *(If `n_rows = 0`, state that no scanned candidates survived the filters.)*
3. **Advanced evidence highlights** *(omit in `standard` mode or when `n_hydrated = 0`)*: security flags, dev/top-10 %, sampled profitable-trader %, KOL buyers, and Solana holder cohorts; note any unhydrated rows when `n_rows > top`.
4. **Excluded rows summary** *(omit if `n_excluded = 0`)*: symbol, address, and `reason` from `data.dropped`.
5. **Coverage and CU footer**: `data.missing`, `meta.retrievedAt`, and `meta.cu` / `data.cu_breakdown`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli price-surge --chain solana --interval 1h --min-market-cap 50000 --max-market-cap 5000000 --short --max-cu 300
```

```text
Solana 1h surge, market cap $50K-$5M: 10 scanned, 10 kept, 0 excluded
#  token   1h change   market cap   1h volume   liquidity
1  ZELDA    +4003.8%     $113.43K    $462.15K     $30.31K
2  ABTC      +877.6%      $61.49K    $107.60K     $49.96K
3  d/acc     +866.1%      $78.71K      $1.49M     $38.12K
4  M4GA      +858.6%     $108.21K      $1.21M     $46.40K
5  d/acc     +495.6%      $69.65K    $379.69K     $20.97K
```

**How to read this output**: Ten Solana tokens matched the 1h surge and $50K-$5M market-cap band in Standard mode (50 CU), with zero Pass-1 structural exclusions. Because Standard mode skips contract security and trader/cohort hydration, run `--mode advanced --with-security --top 3` or `skill-token-dd-score` before treating any survivor as tradable.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Remember that `--max-liq-mcap-ratio` (default `0.005`) enforces a **minimum** liquidity-to-market-cap floor ($L / \text{MCap} \ge 0.005$), retaining its legacy spec parameter name.
- Never describe unhydrated survivors (`hydration_status: "not_requested"` when `limit > top` or in `standard` mode) as having passed advanced security or trader checks.
- Never report `kol_buyer_count: null` as `0 KOL buyers`, and never substitute Solana `holder_tags.kol.holder_count` for `kol_buyer_count`.

### What this result does not prove

- Surviving Pass-1 or Pass-2 filters does not prove a token is safe from a future rug pull, hidden contract exploit, or off-chain insider dump.
- `honeypot_proxy` and `wash_trade_proxy` are heuristic screening signals from 24h trade counts, not bytecode simulation or wash-trade proof.
- `profitable_wallet_ratio` measures at most 10 top-volume wallets on that token, not market-wide trader win rate.
- Exclusions are never backfilled from later pages; `n_rows = 0` means the first scanned page had no survivors, not necessarily the entire chain.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`, `bsc`, `base`, `ethereum`, `robinhood`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 100 tokens per run
- Security checks are optional, in advanced mode only
- Holder checks run on Solana only

### Execution notes

- Arbitrum is unavailable because Token List V3 does not document it. Other upstream chains are outside this skill's implemented scope.
- Standard requests one page of 1–100 tokens for 50 CU. Advanced hydrates at most min(top, limit) first-pass survivors; exclusions are not backfilled. Unhydrated rows have no advanced risk assessment.
- Holder health is Solana-only in this implementation, even though the provider also documents Robinhood. Non-Solana runs omit holder profiles and Solana-only trader options.
- Security is opt-in in advanced mode. Developer/top-10 caps remain unevaluated without security; unknown authority, lock, tax or KOL evidence stays null, not a passed check.
- Trader metrics cover at most ten sampled wallets; 1m/5m screens use a 30m trader window. Holder-profile volume uses 1h. Profitability is not a market-wide win rate; a KOL holder count is not a KOL buyer count.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `UNSUPPORTED_CHAIN` on `arbitrum`: Token List V3 does not support Arbitrum; choose `solana`, `bsc`, `base`, `ethereum`, or `robinhood`.
- `INVALID_INPUT` (`with_security requires advanced mode`): add `--mode advanced` alongside `--with-security`.
- `INVALID_INPUT` when passing surge flags to `case skill-price-surge`: use `birdeye-cli price-surge [flags]` directly, or pass JSON via `birdeye-cli case skill-price-surge --price-surge '{...}'`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-token-dd-score` | Run a full 5-pillar 0-100 due-diligence score and liquidity OHLC gate on a top Solana survivor. |
| `skill-kol-signal` | Inspect full dated KOL buy/sell buckets on a Solana survivor instead of a 10-trader tag sample. |
| `skill-lp-analysis` | Check whether a survivor's liquidity sits in one pool or declined over 4h snapshots. |

### References

| File | When to read |
| --- | --- |
| [references/details.md](references/details.md) | Read when verifying official Birdeye endpoint contracts, exact mathematical derivations, edge-case rules, or JSON output paths. |
| [references/preflight.md](references/preflight.md) | Read when setting up credentials, estimating CU, enforcing `--max-cu`, or sharing a multi-command `workflow create` budget. |
| [references/presentation.md](references/presentation.md) | Read when formatting percentages, missing/unknown fields, overlapping windows, or pagination disclosures. |
| [references/errors.md](references/errors.md) | Read when handling exit code `5` (`partial`), `CU_BUDGET_EXCEEDED`, `RATE_LIMIT`, or upstream HTTP errors. |
| [references/glossary.md](references/glossary.md) | Read when clarifying Birdeye terms (CU, BDS plan tiers, x402, cohort labels, authorities, and FDV). |
| [references/internal-api.md](references/internal-api.md) | Read when integrating the standalone `birdeye-api` HTTP wrapper (`X-API-KEY` forwarding, snake_case inputs, and partial HTTP 200 responses). |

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
