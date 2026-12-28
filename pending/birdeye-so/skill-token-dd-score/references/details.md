<!-- Generated from src/workflows/skill-token-dd-score/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Due-Diligence Score: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-token-dd-score`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.overview` | `GET /defi/token_overview` | [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview) | 18 CU base (21 CU when includes=money_flow) | Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU |
| `token.security` | `GET /defi/token_security` | [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security) | 30 CU fixed | Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table) |
| `token.holder-distribution` | `GET /holder/v1/distribution` | [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution) | 30 CU fixed | Fixed: 30 CU |
| `token.holder-profile` | `GET /token/v1/holder-profile` | [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile) | 30 CU fixed | Fixed: 30 CU |
| `token.holders` | `GET /defi/v3/token/holder` | [Token - Holder (V3)](https://data.birdeye.so/docs/data-api/holder/get-defi-v3-token-holder) | 30 CU fixed | Fixed: 30 CU |
| `token.money-flow` | `POST /defi/v3/token/money-flow` | [Token Money Flow](https://data.birdeye.so/docs/data-api/smart-money/post-defi-v3-token-money-flow) | 10 CU fixed | Fixed: 10 CU |
| `token.liquidity-ohlc` | `GET /defi/v3/liquidity/ohlc/token` | [Liquidity OHLC - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-ohlc-token) | 30 CU provisional (from Token DD specification) | Dynamic-by-resolution: ceil(base * depth * lookback); 30 CU is a provisional local reservation, not a verified billing cap |

## Step-by-step specification

### 1 · `overview`

- **CLI operation & wire endpoint**: `token.overview` (`GET /defi/token_overview`)
- **Official Birdeye reference**: [Token - Overview](https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview)
- **Active mode & max calls**: `standard` & `advanced`; max calls per run: 1
- **CU reservation**: 18 CU base (21 CU when includes=money_flow) *(upstream: Fixed: 18 CU base on live BDS endpoint docs (15 CU in earlier CU summary table); optional Solana includes add CU)*
- **Request parameters**: `address`, `includes: "money_flow"`, `frames: ["1m","5m","15m","30m","1h","2h","4h","24h"]`.
- **Extracted fields & units**: `holder` (count), `marketCap` & `liquidity` (USD), `trade24h`, `uniqueWallet24h`, `v<f>USD`, `vBuy<f>USD`, `vSell<f>USD`, `priceChange<f>Percent` / `v<f>ChangePercent` / `uniqueWallet<f>ChangePercent` / `liquidity<f>ChangePercent` (already `%`), and untagged `moneyFlow` 24h `netUsd`.
- **Missing or failure behavior**: Missing overview leaves `activity` and `holder_base` as `N/A` and records `pipeline_gap: token_overview returned no usable frame data`.

### 2 · `security`

- **CLI operation & wire endpoint**: `token.security` (`GET /defi/token_security`)
- **Official Birdeye reference**: [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security)
- **Active mode & max calls**: `standard` & `advanced`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table))*
- **Request parameters**: `address`.
- **Extracted fields & units**: Present `ownerAddress === null` -> mint inactive (`100`), non-empty string -> active (`0`), absent -> `null` (`N/A`). Same for `freezeAuthority`. `mutableMetadata`: `false -> 100`, `true -> 40`. `lpLocked`: `true -> 100`, `false -> 0`. `creatorPercentage` & `top10HolderPercent` are `0..1` fractions multiplied by `100` once.
- **Missing or failure behavior**: If `isHoneypot === true`, forces `pillars.security.score = 0` and `score.final = 0` (`F / CRITICAL`) regardless of other signals.

### 3 · `distribution`

- **CLI operation & wire endpoint**: `token.holder-distribution` (`GET /holder/v1/distribution`)
- **Official Birdeye reference**: [Token - Holder Distribution](https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution)
- **Active mode & max calls**: `advanced`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `mode: "top"`, `address_type: "wallet"`, `top_n: topN` (10..50, default 50), `include_list: true`, `limit: topN`, `offset: 0`.
- **Extracted fields & units**: `holders[].percent_of_supply` (already `0..100%`). Validates unique wallet addresses and total share `<= 100%`, sorts descending, and sums top 1, 3, 5, and 10 rows (requires at least `n` valid rows for `top(n)`).
- **Missing or failure behavior**: Duplicate wallets, sum `> 100%`, non-zero offset, or fewer than `n` rows invalidates `top(n)` (`N/A`), never padding missing rows with `0%`.

### 4 · `profile`

- **CLI operation & wire endpoint**: `token.holder-profile` (`GET /token/v1/holder-profile`)
- **Official Birdeye reference**: [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile)
- **Active mode & max calls**: `advanced`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `interval: "1h"`.
- **Extracted fields & units**: `tags[]`: `holder_count`, `percent_of_supply` (`0..100%`), `buy_volume_usd` and `sell_volume_usd` (1h window).
- **Missing or failure behavior**: `cohort_risk` requires all three of `dev`, `sniper`, and `bundler` shares to be non-null; if any is missing, `cohort_risk` is `N/A`.

### 5 · `holders`

- **CLI operation & wire endpoint**: `token.holders` (`GET /defi/v3/token/holder`)
- **Official Birdeye reference**: [Token - Holder (V3)](https://data.birdeye.so/docs/data-api/holder/get-defi-v3-token-holder)
- **Active mode & max calls**: `advanced`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `address`, `mode: "wallet"`, `get_holder_infos: true`, `limit: 100`.
- **Extracted fields & units**: Top-100 holder wallet rows exposed in `top_holders` for audit and UI display.
- **Missing or failure behavior**: Failure leaves `top_holders = []` without altering pillar math.

### 6 · `flow`

- **CLI operation & wire endpoint**: `token.money-flow` (`POST /defi/v3/token/money-flow`)
- **Official Birdeye reference**: [Token Money Flow](https://data.birdeye.so/docs/data-api/smart-money/post-defi-v3-token-money-flow)
- **Active mode & max calls**: `advanced`; max calls per run: 1
- **CU reservation**: 10 CU fixed *(upstream: Fixed: 10 CU)*
- **Request parameters**: `token_address`, `frames: ["5m","1h","4h","24h"]`, `wallet_tags: ["smart_money","whales","kol"]`.
- **Extracted fields & units**: Per-tag, per-frame `netUsd` (or `total_value_buy - total_value_sell`) and 24h `smart_money` `total_tx_buy` / `total_tx_sell`. Never attributes untagged overview flow to tagged cohorts.
- **Missing or failure behavior**: Missing flow leaves `sm_flow` and tagged flow components as `N/A`.

### 7 · `liquidity`

- **CLI operation & wire endpoint**: `token.liquidity-ohlc` (`GET /defi/v3/liquidity/ohlc/token`)
- **Official Birdeye reference**: [Liquidity OHLC - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-ohlc-token)
- **Active mode & max calls**: `advanced`; max calls per run: 1
- **CU reservation**: 30 CU provisional (from Token DD specification) *(upstream: Dynamic-by-resolution: ceil(base * depth * lookback); 30 CU is a provisional local reservation, not a verified billing cap)*
- **Request parameters**: `address`, `resolution: liqResolution` (`1m..1D`, default `15m`), `count: liqCandles` (`1..100`, default `96`), `direction: "back"`, `time: to`.
- **Extracted fields & units**: Deduplicates by `unix_time <= time`, sorts ascending, takes latest `liqCandles` bars of `close_liquidity_usd`, `close_exit_liquidity_usd`, and `total_pairs`.
- **Missing or failure behavior**: Fewer than 8 candles makes `stability` `N/A`; fewer than 2 candles makes `trend` `N/A` and sets drawdown gate to neutral `1.0`.

## Complete derivations and rules

**Scoring model: Five-Pillar Mathematical Scoring and Drawdown Gate (`token-dd-reconstructed-v1`)**

### 1. Ramp primitives and pillar renormalization

Every continuous signal maps raw input $x$ onto $[0, 100]$ via smooth Hermite interpolation (in linear or $\log_{10}$ space):

$$t(x, a, b) = \operatorname{clamp}\!\left(\frac{x - a}{b - a},\, 0,\, 1\right), \qquad \operatorname{smooth}(x, a, b) = t^2(3 - 2t)$$

$$\operatorname{log\_ramp}(x, a, b) = \operatorname{smooth}\!\bigl(\log_{10}\max(x, \varepsilon),\, \log_{10} a,\, \log_{10} b\bigr), \qquad \operatorname{inv}(u) = 100(1 - u)$$

Within pillar $p$, signals with `null` inputs are dropped from the available set $\mathcal{A}_p \subseteq \mathcal{D}_p$ rather than zero-filled:

$$S_p = \frac{\sum_{i \in \mathcal{A}_p} w_i s_i}{\sum_{i \in \mathcal{A}_p} w_i}, \qquad \operatorname{Coverage}_p = \frac{\sum_{i \in \mathcal{A}_p} w_i}{\sum_{i \in \mathcal{D}_p} w_i}$$

### 2. Declared Solana pillar weights, drawdown gate, and final score

| Pillar $p$ | Declared weight $W_p$ | Sub-signals (declared weights) |
| --- | ---: | --- |
| `security` | $0.17$ | `mint_authority` ($0.20$), `creator_dump` ($0.20$), `freeze_authority` ($0.18$), `lp_lock` ($0.14$), `metadata` ($0.08$), `not_freezable` ($0.05$); `not_lst` ($0.03$) & `not_fake` ($0.02$) stay `N/A` |
| `holders` | $0.28$ | `conc_top1` ($0.23$), `holder_base` ($0.20$), `conc_top10` ($0.17$), `conc_top3` ($0.15$), `sniper_density` ($0.15$), `cohort_risk` ($0.10$) |
| `activity` | $0.20$ | `engagement` ($0.40$), `momentum` ($0.30$), `drawdown` ($0.20$), `buy_pressure` ($0.10$) |
| `liquidity` | $0.25$ | `depth` ($0.30$), `stability` ($0.25$, needs $\ge 8$ candles), `valuation` ($0.20$), `trend` ($0.15$), `pairs` ($0.10$) |
| `smart_money` | $0.10$ | `sm_flow` ($0.30$), `sm_presence` ($0.25$), `sm_quality` ($0.20$), `whale` ($0.15$), `kol` ($0.10$) *(omitted in `standard`)* |

Available pillars $\mathcal{P}_{\text{avail}}$ renormalize to $\tilde{W}_p = W_p / \sum_{q \in \mathcal{P}_{\text{avail}}} W_q$, yielding $\text{Base} = \sum_{p \in \mathcal{P}_{\text{avail}}} \tilde{W}_p S_p$. From the OHLC peak-to-current drawdowns $D_{\text{liq},\%} = 100(\max L - L_{\text{curr}})/\max L$ and $D_{\text{exit},\%} = 100(\max E - E_{\text{curr}})/\max E$:

$$G = 1 - \max\!\Bigl(0.10 \cdot \operatorname{smooth}(D_{\text{liq},\%},\, 20,\, 70),\; 0.15 \cdot \operatorname{smooth}(D_{\text{exit},\%},\, 20,\, 70)\Bigr) \in [0.85,\, 1.00]$$

$$\text{FINAL} = \begin{cases} 0 & \text{if } \texttt{isHoneypot} = \text{true} \\ \text{null} & \text{if } \mathcal{P}_{\text{avail}} = \varnothing \\ \text{Base} \times G & \text{otherwise} \end{cases}$$

### 3. Rating bands

`A+` $\ge 95$ (`HOT`) · `A` $\ge 85$ (`STRONG`) · `B+` $\ge 80$ (`OK`) · `B` $\ge 70$ (`FAIR`) · `C+` $\ge 65$ (`WATCH`) · `C` $\ge 55$ (`CAUTION`) · `D` $\ge 40$ (`RISKY`) · `E` $\ge 20$ (`HIGH RISK`) · `F` $< 20$ (`CRITICAL`). Full sub-signal equations are in [the extended notes below](#extended-notes-and-edge-cases).

## Extended notes and edge cases

### Complete sub-signal mathematical specification (`token-dd-reconstructed-v1`)

#### Pillar 1: Security ($W_{\text{security}} = 0.17$, declared signal sum $= 0.95$, max achievable coverage $= 0.90 / 0.95 \approx 94.74\%$)

- `mint_authority` ($w = 0.20$): $100$ if explicit `ownerAddress === null`; $0$ if active string; `null` if property absent.
- `freeze_authority` ($w = 0.18$): $100$ if explicit `freezeAuthority === null`; $0$ if active string; `null` if property absent.
- `metadata` ($w = 0.08$): $100$ if `mutableMetadata === false`; $40$ if `true`; `null` otherwise.
- `lp_lock` ($w = 0.14$): $100$ if `lpLocked === true`; $0$ if `false`; `null` otherwise.
- `creator_dump` ($w = 0.20$): requires non-null $c_{\%} = 100 \cdot \texttt{creatorPercentage}$ and all three booleans $m_{\text{mint}}, m_{\text{freeze}}, m_{\text{mut}} \in \{0, 1\}$:
  $$P_{\text{auth}} = 0.6 + 0.4 \cdot \frac{m_{\text{mint}} + m_{\text{freeze}} + m_{\text{mut}}}{3}, \qquad s_{\text{creator\_dump}} = 100 \cdot \Bigl(1 - \operatorname{smooth}(c_{\%},\, 5,\, 30) \cdot P_{\text{auth}}\Bigr)$$
- `not_freezable` ($w = 0.05$): $100$ if both mint and freeze are renounced ($m_{\text{mint}} = 0 \land m_{\text{freeze}} = 0$); $0$ if either is active; `null` if either is unknown.
- `not_lst` ($w = 0.03$) & `not_fake` ($w = 0.02$): always `null` (`N/A`; no canonical LST/mint registry supplied).
- **Hard block**: if `isHoneypot === true`, $S_{\text{security}} = 0$ and $\text{FINAL} = 0$.

#### Pillar 2: Holders ($W_{\text{holders}} = 0.28$)

- `conc_top1` ($w = 0.23$): $100\bigl(1 - \operatorname{smooth}(\text{top}_1,\, 10,\, 95)\bigr)$ *(Advanced only)*.
- `conc_top3` ($w = 0.15$): $100\bigl(1 - \operatorname{smooth}(\text{top}_3,\, 20,\, 98)\bigr)$ *(Advanced only)*.
- `conc_top10` ($w = 0.17$): $100\bigl(1 - \operatorname{smooth}(\text{top}_{10},\, 20,\, 100)\bigr)$ (wallet distribution in `advanced`; `100 * top10HolderPercent` token-account fallback in `standard`).
- `holder_base` ($w = 0.20$): $100 \cdot \operatorname{log\_ramp}(H,\, 10^{1.7},\, 10^{3.7})$ where $10^{1.7} \approx 50.1$ and $10^{3.7} \approx 5011.9$ holders.
- `cohort_risk` ($w = 0.10$): for $R_{\text{cohort}} = p_{\text{dev}} + p_{\text{sniper}} + p_{\text{bundler}}$ (requires all three tags present), $100\bigl(1 - \operatorname{smooth}(R_{\text{cohort}},\, 5,\, 35)\bigr)$.
- `sniper_density` ($w = 0.15$): $100\bigl(1 - \operatorname{smooth}(N_{\text{sniper}},\, 5,\, 20)\bigr)$.

#### Pillar 3: Activity ($W_{\text{activity}} = 0.20$)

- `engagement` ($w = 0.40$): equal-weight mean of available ramps:
  $$s_{\text{engagement}} = 100 \cdot \operatorname{mean}_{\text{avail}}\Bigl(\operatorname{log\_ramp}(T_{24\text{h}}, 20, 15000),\; \operatorname{smooth}(V_{24\text{h}}/L, 0.01, 3),\; \operatorname{smooth}(V_{24\text{h}}/M, 0.00751, 1.6202),\; \operatorname{smooth}(W_{24\text{h}}, 3, 353)\Bigr)$$
- `buy_pressure` ($w = 0.10$): across $f \in \{5\text{m}, 1\text{h}, 4\text{h}, 24\text{h}\}$ with weights $(0.15, 0.25, 0.25, 0.35)$ and $r_f = V_{\text{buy},f} / (V_{\text{buy},f} + V_{\text{sell},f})$:
  $$\bar{s}_{\text{bp}} = \operatorname{mean}_w\!\left(100 \cdot \operatorname{clamp}\!\left(\frac{r_f - 0.43}{0.24}, 0, 1\right)\right), \qquad s_{\text{tilt}} = 100 \cdot \operatorname{smooth}\!\left(\frac{\text{Net}_{24\text{h}}}{V_{24\text{h}}}, -0.10, 0.15\right)$$
  $$s_{\text{buy\_pressure}} = \begin{cases} 0.9\,\bar{s}_{\text{bp}} + 0.1\,s_{\text{tilt}} & \text{if } s_{\text{tilt}} \neq \text{null} \\ \bar{s}_{\text{bp}} & \text{otherwise} \end{cases}$$
- `momentum` ($w = 0.30$): across $f \in \{15\text{m}, 1\text{h}, 4\text{h}, 24\text{h}\}$ weighted $(0.10, 0.20, 0.30, 0.40)$, frame tone $\tau_f$ blends available percentage changes:
  $$\tau_f = \operatorname{mean}_w\!\left(0.30\tanh\frac{\Delta P_f}{35},\; 0.35\tanh\frac{\Delta V_f}{90},\; 0.25\tanh\frac{\Delta W_f}{60},\; 0.10\tanh\frac{\Delta L_f}{40}\right), \qquad s_{\text{momentum}} = 50 + 50\,\bar{\tau}$$
- `drawdown` ($w = 0.20$): inverse of worst nested give-back or 1h sell-off:
  $$D_{\max} = \max_{\text{avail}}\Bigl\{\operatorname{smooth}(\max(0, \Delta P_{24\text{h}} - \Delta P_{1\text{h}}), 12, 65),\; \operatorname{smooth}(\max(0, \Delta P_{24\text{h}} - \Delta P_{4\text{h}}), 12, 65),\; \operatorname{smooth}(\max(0, \Delta P_{4\text{h}} - \Delta P_{1\text{h}}), 12, 65),\; \operatorname{smooth}(-\Delta P_{1\text{h}}, 15, 60)\Bigr\}$$
  $$s_{\text{drawdown}} = 100(1 - D_{\max})$$

#### Pillar 4: Liquidity ($W_{\text{liquidity}} = 0.25$)

Let $L_{\text{now}}$ be latest OHLC `close_liquidity_usd` (or overview `liquidity` fallback), $E_{\text{now}}$ be latest `close_exit_liquidity_usd`, $\text{swing}(X) = 100(\max X - \min X)/\max X$, and $\text{exit\_floor} = 100 \cdot \min(E)/\max(E)$:

- `depth` ($w = 0.30$): $\operatorname{mean}_w\!\bigl(0.45 \cdot 100\operatorname{log\_ramp}(L_{\text{now}}, 1500, 800000),\; 0.55 \cdot 100\operatorname{log\_ramp}(E_{\text{now}}, 1000, 400000)\bigr)$.
- `stability` ($w = 0.25$, requires $\ge 8$ valid observations per series):
  $$s_{\text{stability}} = \operatorname{mean}_w\!\Bigl(0.35\,\operatorname{inv}\bigl(\operatorname{smooth}(\text{swing}(L), 10, 60)\bigr),\; 0.40\,\operatorname{inv}\bigl(\operatorname{smooth}(\text{swing}(E), 10, 60)\bigr),\; 0.25 \cdot 100\operatorname{smooth}(\text{exit\_floor}, 20, 90)\Bigr)$$
- `valuation` ($w = 0.20$): $\operatorname{mean}_w\!\bigl(0.45\,\operatorname{inv}(\operatorname{log\_ramp}(M/L_{\text{now}}, 20, 500)),\; 0.55\,\operatorname{inv}(\operatorname{log\_ramp}(M/E_{\text{now}}, 40, 1000))\bigr)$.
- `trend` ($w = 0.15$, requires $\ge 2$ liquidity candles): $50 + 50\tanh\!\bigl(\frac{100(L_{\text{curr}} - L_{\text{first}})/L_{\text{first}}}{30}\bigr)$.
- `pairs` ($w = 0.10$): $100 \cdot \operatorname{smooth}(\max_t \texttt{total\_pairs}_t,\, 1,\, 5)$.

#### Pillar 5: Smart Money ($W_{\text{smart\_money}} = 0.10$, Advanced only)

For cohort tag $g \in \{\texttt{smart\_money}, \texttt{whales}, \texttt{kol}\}$ with bounds $(a_g, b_g) \in \{(-0.05, +0.12), (-0.08, +0.08), (-0.05, +0.06)\}$ across frames $f \in \{5\text{m}, 1\text{h}, 4\text{h}, 24\text{h}\}$ weighted $(0.15, 0.25, 0.25, 0.35)$:

$$\bar{F}_g = \operatorname{mean}_w\!\left(100 \cdot \operatorname{smooth}\!\left(\frac{\text{Net}_{g,f}}{V_f},\, a_g,\, b_g\right)\right), \qquad A_g = \frac{\sum_{f : \operatorname{sign}(\text{Net}_{g,f}) = \operatorname{sign}(\bar{F}_g - 50)} w_f}{\sum_{f \in \text{usable}} w_f}$$

$$F_g = 50 + (\bar{F}_g - 50)(0.75 + 0.25 A_g)$$

- `sm_presence` ($w = 0.25$): equal mean of $100\operatorname{smooth}(N_{\text{smart\_trader}}, 0, 25)$ and $100\operatorname{smooth}(p_{\text{smart\_trader}}, 0, 8)$.
- `sm_flow` ($w = 0.30$): $0.55 F_{\text{smart\_money}} + 0.45 \cdot 100\operatorname{clamp}\!\bigl((r_{\text{tx},24\text{h}} - 0.40)/0.35,\, 0,\, 1\bigr)$ where $r_{\text{tx},24\text{h}} = \text{tx}_{\text{buy}} / (\text{tx}_{\text{buy}} + \text{tx}_{\text{sell}})$.
- `sm_quality` ($w = 0.20$): $0.55 \cdot 100\operatorname{smooth}(p_{\text{smart\_trader}}, 0, 10) + 0.45 \cdot 100\operatorname{clamp}\!\bigl((r_{\text{vol},1\text{h}} - 0.45)/0.30,\, 0,\, 1\bigr)$.
- `whale` ($w = 0.15$): equal mean of $100\operatorname{smooth}(N_{\text{whales}}, 0, 20)$, $100\operatorname{smooth}(p_{\text{whales}}, 0, 12)$, and $F_{\text{whales}}$.
- `kol` ($w = 0.10$): equal mean of $100\operatorname{smooth}(N_{\text{kol}}, 0, 40)$, $100\operatorname{smooth}(p_{\text{kol}}, 0, 8)$, and $F_{\text{kol}}$.

## Output field dictionary

### Envelope invariants

- `schemaVersion`: integer `1`.
- `data.status` and `meta.coverage`: `"complete-for-requested-scope"` (CLI exit code `0`) when every planned step and required check succeeded, or `"partial"` (CLI exit code `5`) when any step failed, returned empty, truncated pages, or left required observations unknown. Always parse stdout JSON on exit code `5`.
- `data.missing`: array explaining every skipped, truncated, or unavailable step or metric.
- `meta.retrievedAt`: ISO-8601 UTC retrieval timestamp.
- `meta.cu`: local SQLite ledger reservation summary (`attempts`, `estimatedCu`, `uncertainCu`).
- `--short` behavior: compacts large raw `data.sources` arrays to 5 preview items on stdout (`meta.outputTruncation`) while preserving full derived findings and full SQLite history.

### Skill-specific fields

| JSON path | Type | Meaning |
| --- | --- | --- |
| `data.skillAnalysis.findings[0].score` | `object` | `{ final, base, rating, verdict, weights_used, pillar_points }`. |
| `data.skillAnalysis.findings[0].pillars.<name>` | `object` | `{ score, coverage, signals: { <signal>: { weight, score, input, rule } } }`. |
| `data.skillAnalysis.findings[0].gate_detail` | `object` | `{ gate, liquidity_drawdown_pct, exit_drawdown_pct, liquidity_penalty, exit_penalty, binding }`. |
| `data.skillAnalysis.findings[0].liquidity_stats` | `object` | Window span plus `liquidity` and `exit_liquidity` series stats (`current`, `min`, `max`, `median`, `mean`, `std`, `drawdown_pct`, `drawdown_from_peak_pct`, `trend_pct`). |
| `meta.rescore` | `object` (on `--rescore` runs) | Original `sourceRunId` and `sourceCu` preserved separately while the re-scored run records 0 live CU. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
- [internal-api.md](internal-api.md): standalone `birdeye-api` HTTP server contract and `X-API-KEY` header forwarding.
