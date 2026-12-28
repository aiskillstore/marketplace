# Shared Presentation and Interpretation Rules

Apply these rules to every answer produced from a Birdeye skill output.

## 1. Missing vs. zero vs. passed

- Keep `null`, `unknown`, `N/A`, and omitted fields distinct from numeric `0` and boolean `false`. Do not fill gaps with guesses or zeros.
- Never report a missing security flag (`isHoneypot: null`, `lpLocked: null`, absent `ownerAddress` or `freezeAuthority`, or unknown transfer tax) as "safe", "passed", or `0%`. Never call a token or wallet "safe".
- On Solana security payloads, an explicit `null` value on a **present** `ownerAddress` or `freezeAuthority` field (or the all-ones sentinel `11111111111111111111111111111111` for `freezeAuthority`) means that authority is revoked. If the property itself is absent or malformed, report it as `unknown`.

## 2. Unit, scale, and formatting discipline

- **Fractions vs. percentages**:
  - `token.security` fields `creatorPercentage` and `top10HolderPercent` arrive as `0..1` fractions; multiply by `100` once to display `%` (the normalized `skillAnalysis` tables already convert them).
  - `token.holder-distribution` and `token.holder-profile` fields `percent_of_supply`, plus `token.overview` `*ChangePercent` fields, are already `0..100` percentages; never multiply them by `100` again.
  - `portfolio.pnl-details` ratio fields (`realized_profit_percent`, `total_percent`) are decimals where `-0.5` means `-50%` and `0.25` means `+25%`.
- **Wallet vs. token-account concentration**: `token.security.top10HolderPercent` measures top-10 **token accounts**, whereas `token.holder-distribution` (`address_type=wallet`) measures top **wallets**. Label which basis is shown and never interchange them.
- **Valuation & volume**: keep USD volumes (`*_usd`, `v24hUSD`) separate from raw or UI-scaled token amounts. When `marketCap` is `null`, report it as unavailable rather than substituting `fdv`.
- **Addresses & numbers**: show full addresses in code formatting so the user can copy and verify them (a short form like `So11...1112` is fine in prose next to the full value). Format USD values above $1 with thousands separators and at most two decimals (`$1,234.56`), keep significant digits for tiny prices (`$0.00001234`), and use tables for lists (rankings, holders, traders) and concise bullet summaries for single subjects.

## 3. Non-additive windows, cohorts, and scopes

- **Overlapping time windows**: rolling windows (`1m`, `5m`, `1h`, `4h`, `24h` or `24h`, `7d`, `30d`, `90d`, `all`) overlap. Present them side by side; never add them together.
- **Overlapping wallet tags**: Birdeye cohort tags (`dev`, `sniper`, `bundler`, `insider`, `smart_trader`, `whales`, `kol`) are non-exclusive. One wallet can carry multiple tags, so never sum `percent_of_supply` or `holder_count` across tags as unique supply or unique people (unless an explicit heuristic rule such as Token DD `cohort_risk` defines a tag-sum index, in which case state that tags can overlap).
- **Bucket wallet counts**: in `wallet-tags-tracker`, the same wallet trading in three hourly buckets appears in each bucket. Never sum per-bucket wallet counts into unique wallets; use `observedUniqueWallets` from deduplicated `details` samples and state that it covers the fetched sample only.
- **Token PnL vs. wallet PnL**: `token.top-traders` PnL covers only that single token over the selected window. Never sum per-token trader PnL across tokens to claim wallet-wide PnL or win rate.

## 4. Mandatory provenance and coverage footer

Every response to the user must state:
1. Subject (address/symbol or discovery filters), chain (`meta.chain`), and mode/depth used.
2. Observation time (`meta.retrievedAt` in UTC) and sample bounds (for example, "1 page of 50 holders", "96 x 15m candles", "up to 100 positions").
3. Coverage status (`meta.coverage`: `complete-for-requested-scope` or `partial`) and any material items in `data.missing`.
4. CU accounting (`meta.cu` estimated/reserved CU, or `0 CU` for `--estimate-cu`, `history show`, and `--rescore`). Note that CU numbers are local catalog reservations before billing reconciliation.

## 5. Epistemic boundary

Scores, letter grades (`A+` to `F`), verdicts (`HOT` to `CRITICAL`), wallet alpha scores, candlestick pattern scores, and KOL dominance labels are deterministic research heuristics over bounded API samples. Results support research, not trading advice: never frame them as buy/sell/copy-trade commands, guaranteed contract safety, verified real-world KOL identity, or expected copy-trading ROI.
