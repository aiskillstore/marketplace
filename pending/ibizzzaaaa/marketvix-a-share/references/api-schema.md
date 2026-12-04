# MarketVIX Agent API 字段参考（v1）

四个按次付费接口均遵循统一的 HTTP 402（Machine Pay / Alipay AI Pay）响应信封格式。

---

## 1. 通用响应结构

### 1.1 付款前（HTTP `402 Payment Required`）
- **Header**：`Payment-Needed`（Base64URL 编码 JSON，含 `protocol` 与 `method` 及商户 `seller_signature`）
- **Body**：
  - `out_trade_no`：商户订单号
  - `amount`：单价字符串（`"0.50"` / `"0.30"` / `"0.80"` / `"0.15"`），`currency: "CNY"`
  - `goods_name` / `resource_id` / `service_id` / `pay_before`
  - `data_as_of`：本次实际返回的交易日（`YYYY-MM-DD`）
  - `is_intraday`：固定 `false`
  - `update_schedule`：晚间更新时间及盘中查询提示
  - （仅服务 3）`resolved_stock`（`{ stock_id, stock_name }`）、`trade_date`（报价的收盘行情交易日，等于 `data_as_of`）、`snapshot_version`（完整版本号）和 `snapshot_version_date`（版本号的日期部分）。缺少清单交易日时返回 `503 TRADE_DATE_UNAVAILABLE`，不生成账单。

### 1.2 付款并履约确认后（HTTP `200 OK`）
- **Header**：`Payment-Validation`（Base64URL 编码回执 `{ trade_no, out_trade_no, validated: true, resource_id }`）
- **Body**：
  - `ok`: `true`
  - `resource_id` / `trade_no` / `out_trade_no`
  - `already_fulfilled`：幂等重试时为 `true`
  - `fulfillment_confirmed`: `true`
  - `presentation_instruction`：展示引导提示（优先完整展示 `content.report_markdown` 并附上在线可视化链接）
  - `report_url`：HMAC 签名订单专属在线 HTML 研报 URL（`GET /api/agent/v1/report/<out_trade_no>?token=...`）
  - `card_svg_url`：HMAC 签名订单专属高清矢量 SVG 卡片 URL（`GET /api/agent/v1/card/<out_trade_no>.svg?token=...`）
  - `content`：对应服务的白名单业务载荷（均包含服务端生成的中文投研简报字段 `report_markdown`）

---

## 2. 服务 1：`POST /api/agent/v1/market-snapshot`（¥0.50）

`content` 主要字段：
- `as_of`、`data_schedule`、`update_boundary`、`disclaimer`
- `snapshot_summary`：`term_structure_inverted_count`、`term_structure_inverted_markets`、`highest_iv_market`、`lowest_iv_market`、`highlights`
- `volatility[]`（`io` 沪深300 / `ho` 上证50 / `mo` 中证1000）：
  - `index_close`、`implied_pct`、`vix_model`、`iv_change_1d_pp` / `5d` / `20d`、`iv_streak`、`iv_observed_window`（`sample_days` / `min_pct` / `max_pct` / `percentile_60d` / `percentile_full_window`）
  - `realized_5d_pct` / `20d` / `60d` 及各自 1 日变动、`spread_pct`（隐波减 RV20）
  - `term_structure`（`maturity_near` / `maturity_next` / `near_iv_pct` / `next_iv_pct` / `term_spread_pp` / `inverted`）
  - `implied_forward`（`near_price` / `near_basis_pct` / `next_price` / `next_basis_pct`）
- `cross_market_spreads`：`mo_minus_io_iv_pp`、`ho_minus_io_iv_pp`、`mo_minus_ho_iv_pp`
- `option_positioning`：`status`、`as_of`、`items[]`（近月合约 `expiry` / `days_to_expiry` / `oi_share_pct` / `call_oi` / `put_oi` / `max_call_oi_strike` / `max_put_oi_strike` 及各到期分布摘要）
- `pcr`：`io` / `ho` / `mo` 下含 `market`、`near_month`、`far_months`、`atm_near_spot` 四组，每组含 `vol_pcr`、`oi_pcr`、`amount_pcr` 及各自 `change_1d` 和绝对成交/持仓手数
- `futures[]`（`ih` / `if` / `ic` / `im`）：`index_close`、`fut_close`、`basis_points`、`basis_pct`、`basis_state`、`basis_change_1pp/5pp/20pp`、`basis_percentile_120`、`oi`、`oi_change_1d/5d/20d_pct`、`volume_ratio_20`、`price_change_1d_pct`、`regime`、`regime_20d_counts`、中信席位 `seat_long_hld`/`short_hld`/`net_hld` 及 `5d`/`20d` 变化
- `financing`、`style`（四大宽基 5/20/60 日收益与最大回撤）、`key_signals[]`（14 项日度信号）

### 市场情绪的展示口径

页头显示 `as_of`。每个标的、期权持仓和两融按自身数据日展示。隐波与实际波动均为年化百分数，`implied_pct = 20.61` 显示为 20.61%。`spread_pct` 是同日隐波减 RV20 的差值，单位为百分点。PCR 是比值，融资余额及其变动的单位为亿元。

`snapshot_summary.term_structure_observed_count` 给出当日可判断倒挂的标的数；分母为零时 `term_structure_inverted_count` 为 `null`。两标的同日有读数时才给出对应的跨市场差值。三标的数据齐全时才给出全组最高与最低隐波。期指的 `basis_date`、`activity_date`、`regime_date`、`seat_date` 分别对应基差、交易活跃度、价仓状态和席位读数。

2026-11-26 本地存档的聊天简版示例如下。

| 指数 | 隐波 | 20 日实际波动 | 差值（百分点） |
| --- | ---: | ---: | ---: |
| 上证 50 | 16.26% | 9.27% | +6.99 |
| 沪深 300 | 20.61% | 14.06% | +6.55 |
| 中证 1000 | 40.13% | 40.92% | −0.79 |

---

## 3. 服务 2：`POST /api/agent/v1/close-review`（¥0.30）

`content` 主要字段：
- `trade_date`、`generated_at`、`data_schedule`、`update_boundary`、`disclaimer`
- `headline`、`summary`、`sector_status`
- `market_state`：`label`、`bias`、`confidence`、`evidence[]`、`risk`
- `indices[]`（上证/沪深300/全A/创业板/科创50/中证1000）
- `breadth`：`up`、`down`、`up_ratio_pct`、`limit_up`、`limit_down`、`broken_board`、`broken_board_rate_pct`、`consecutive_limit_up`、`max_consecutive_limit`、`ladder_summary[]`
- `total_sector_turnover_yi` 与 `sectors[]`（11 个一级行业 `code`/`name`/`change_pct`/`turnover_yi`/`turnover_share_pct`/`rank`/`previous_rank`/`rank_delta`/`turnover_change_pct`/`top3_streak`）
- `active_stocks[]`（成交额前 5 活跃股含 `appearance_streak` 与 `new_to_top5`）
- `historical_percentiles`：近 60 日窗口内的 `up_ratio_pct_percentile`、`turnover_yi_percentile`、`limit_up_percentile`、`turnover_vs_5d_pct`
- `sector_structure`：`top3_turnover_share_pct`（前 3 行业成交集中度）、`top3_by_turnover[]`、`leader`、`laggard`、`biggest_rank_jump`、`biggest_rank_drop`
- `derivatives_context`：跨市场交叉验证摘要（`options_iv` 期权隐波与期限倒挂 / 大小盘剪刀差、`pcr` 持仓 PCR 及认购/认沽持仓增减、`volatility` 多周期 RV5/20/60、`futures` 基差与价仓象限、`financing` 两融余额及融资买入占比【单列 `source_date`】）
- `changes` 与 `insights`（`summary_points[]`、`retrospective` 前日核验延续情况、`next_day_baselines` 次日客观基线、`limitations[]`）
- `report_markdown`：可直接呈现的中文收盘复盘与跨市场验证报告

### 收盘复盘的展示口径

页头显示行情交易日 `trade_date`。上涨占比以涨跌家数之和为分母。指数与行业涨跌幅用百分数，涨跌停用家数，成交额用亿元。两日上涨占比之差使用百分点，板块覆盖不足时注明范围。

`changes.metrics[].unit` 对应原读数，`delta_unit` 对应变化量。涨停梯队按交易日匹配，数据源未提供 ST 范围时 `excludes_st` 为 `null`。旧快照缺少部分行业时仅展示可用读数，完整行业回退排名与成交额占比需要覆盖全部 11 个行业。

2026-11-26 本地归档中，上涨 1,766 家、下跌 3,640 家，上涨占比 32.67%。前一日的上涨占比为 10.62%，当日提高 22.05 个百分点。

---

## 4. 服务 3：`POST /api/agent/v1/stock-valuation`（¥0.80）

`content` 主要字段：
- `snapshot_version`、`snapshot_version_date`、`rule_version`、`stock_id`、`stock_name`、`trade_date`、`report_end_date`、`report_ann_date`、`board`、`industry[]`、`archetype`、`risk_level`、`close_price`、`total_mv_yi`、`data_schedule`、`disclaimer`
- `field_units`、`field_labels`、`presentation` 提供字段单位、中文标签和展示规则。
- `valuation_range`：`status`、`rating_l1`、`stance`、`bear_price`、`base_low_price`、`base_mid_price`、`base_high_price`、`bull_price`、`gap_mid_price`、`gap_mid_pct`、`weights`、`peer_summary`
- `valuation_multiples`：`pe_ttm_dt`、`pe_ttm_parent`、`pb_common`、`ev_ebit`、`ev_gp`、`fcf_yield`、`bps`、`common_bps`
- `capital_structure`：`broad_cash_yi`、`interest_bearing_debt_yi`、`net_cash_yi`、`minority_int_yi`、`common_equity_yi`、`refined_ev_yi`、`goodwill_yi`
- `models[]`：启用估值模型明细、权重、`selection_reason` 选用依据、`peer_multiples`（`pe_stats`/`ev_ebit_stats`/`ev_gp_stats`/`ev_sales_stats` 等）、`peers[]`（细分同业可比公司明细）、`key_assumptions`（含 `normalized_earnings` 阻尼营收/净利率假设及 `fcff_dcf_nwc_adj` 完整 Beta/Ke/Kd/税率/WACC 参数）、`cashflow_summary`（DCF 显性期/终值 PV 拆解与 5 年预测 FCFF）、`sensitivity` / `sensitivity_matrix`、DDM `key_assumptions`、SOTP 分部 `segments[]`
- `reverse_valuation`：20x/25x/30x/同业 PE 隐含稳态净利润、当前与同业 `EV/GP` / `EV/Sales`、反推 5 年营收复合增速与第 5 年隐含营收
- `financial_metrics`、`annual_history[]`（近 4 年年报）、`recent_quarters[]`（近 5 季报）、`financial_flags`（`red_flags`/`yellow_flags`/`checkpoints`）、`excluded_models[]`、`active_forecast`、`active_express`、`report_markdown`

### 展示口径（仅限服务 3）

- **日期**：报价使用清单的 `trade_date`；交付使用 `content.trade_date` 标注“收盘行情截至”。`snapshot_version_date` 是完整 `snapshot_version` 的日期前缀，不是交易日或财报日期。`report_end_date` 是报告期末，`report_ann_date` 是公告日。报价和交付之间如有更新，以交付版本为准并说明差异。
- `presentation.primary_conclusion_field` 指向 `valuation_range.stance`。正文用它展示二级综合模型估值结论。它优先读取模型汇总，缺失时读取清单的二级描述。`presentation.screening_classification_field` 指向 `valuation_range.rating_l1`，供筛选或补充展示，并标明“一级初筛档位”。结论缺失时省略该项。
- v1 保留已有字段名和数值。`field_units` 按相对 `content` 的字段路径标注单位（`[]` 代表数组项，`*` 代表任一模型键）。用对应的 `presentation.unit_formats[单位]` 把数值乘以 `multiplier`，再加 `suffix`。`ratio` 乘 100 加 `%`，`percent` 原值加 `%`，`multiple` 原值加 `x`。`null` 表示未提供。

| 字段路径（节选） | 存储单位 | 展示示例 |
| --- | --- | --- |
| `valuation_range.gap_mid_pct`、`models[].gap_mid_pct` | ratio | `0.1329` → `13.29%` |
| `financial_metrics.ttm_gross_margin` | ratio | `0.8987` → `89.87%` |
| `financial_metrics.dividend_yield_ttm`、`financial_metrics.buyback_yield_12m` | ratio | `0.0352` → `3.52%`；`0.0035` → `0.35%` |
| `financial_metrics.total_shareholder_yield` | ratio | `0.0387` → **股息率与回购收益率合计 3.87%**，不含股价涨跌，不是持有期总回报 |
| `financial_metrics.roe_dt_latest`、`financial_metrics.roe_dt_3y_med`、`annual_history[].roe_dt` | percent | `24.94` → `24.94%`；`36.18` → `36.18%` |
| `models[].key_assumptions.fcf_div_coverage` | multiple | `1.62` → `1.62x` |

**排版示例**。贵州茅台（600519.SH），快照版本日期 2026-11-26，收盘行情截至 2026-11-25，财报截至 2026-09-30。该例收盘价较模型中枢高 13.29%，二级综合模型估值结论为“偏贵（高溢价乐观定价）”。如需展示“大致匹配”，按 `field_labels` 标明它是一级初筛档位。

### 聊天简版示例

#### 贵州茅台 · 600519.SH

收盘行情 2026-11-25 · 财报期末 2026-09-30 · 非实时盘中行情

**综合估值结论**　偏贵（高溢价乐观定价）

| 收盘价（元） | 估值中枢（元） | 相对中枢偏离 |
| ---: | ---: | ---: |
| 1,474.84 | **1,301.79** | **+13.29%** |

| 悲观 | 中性下沿 | 中枢 | 中性上沿 | 乐观 |
| ---: | ---: | ---: | ---: | ---: |
| 921.82 | 1,120.85 | **1,301.79** | 1,458.35 | 1,715.25 |

**模型对照**

| 模型 | 权重 | 中枢（元） |
| --- | ---: | ---: |
| 同业可比 PE | 33.33% | 1,379.61 |
| 细分赛道 EV/EBIT 与 EV/GP | 33.33% | 1,319.29 |
| 两阶段 FCFF DCF | 16.67% | 1,125.83 |
| 两阶段 DDM | 16.67% | 1,287.07 |

**财务读数**　TTM 股息率 3.52% · 最近报告期扣非 ROE 24.94% · 红灯 0 项 · 黄灯 0 项

实际报告末尾附该次响应中的 `disclaimer`。

---

## 5. 服务 4：`POST /api/agent/v1/macro-rates-valuation`（¥0.15 · `API_D312386B06934147`）

`content` 主要字段：
- `as_of`、`data_schedule`、`update_boundary`、`disclaimer`、`report_markdown`
- `summary`：`highlights[]`、`bond_curve_status`、`ten_year_status`、`index_valuation_status`
- `bond_curve`：
  - `date`、`status`（`ok` / `partial` / `unavailable` / `not_published` / `invalid`）
  - `tenors`：`["3m", "6m", "1y", "3y", "5y", "7y", "10y", "30y"]`（不含 2 年期）
  - `yields_pct`：8 个关键期限当前到期收益率（年化 `%`，保留 4 位小数）
  - `weekly_change_bp` / `monthly_change_bp`：较 7 / 30 自然日前最近完整曲线观察日的 BP 变动（`1 BP = 0.01 个百分点`）
  - `comparison_dates`：`current`、`week_target`、`week_actual`、`month_target`、`month_actual`
  - `spreads_bp`：`10y_1y`、`30y_10y`（BP）
  - `coverage`：`start_date`、`end_date`、`observations`、`partial_observations`、`notes[]`
- `ten_year_bond`（股票共同交易日口径）：
  - `date`、`status`、`basis`（`stock_common_dates`）、`calendar_verified`、`yield_pct`
  - `changes_bp`（`1d` / `5d` / `20d`）、`change_windows`
  - `observed_range`：`start_date`、`end_date`、`valid_observations`、`expected_observations`、`low_pct`、`high_pct`、`position_pct`（仅观察窗极值位置，非历史分位数）
- `bond_equity_quadrant`（沪深 300 × 10Y 收益率近 20 个共同交易日）：
  - `window_days`、`expected_days`、`valid_days`、`calendar_verified`
  - `counts`：`equity_up_yield_up`、`equity_up_yield_down`、`equity_down_yield_up`、`equity_down_yield_down`、`flat`
  - `latest`：`date`、`csi300_return_pct`、`bond_10y_change_bp`、`quadrant`
- `index_valuation`（`sse50` 上证50 / `csi300` 沪深300 / `csi500` 中证500 / `csi1000` 中证1000）：
  - `requested_as_of`、`as_of`、`status`（`ok` / `stale` / `missing_date` / `unavailable`）、`source`（`指数日度统计`）、`sampled_days`、`coverage_start`
  - `items[]`：每项含 `id`、`code`、`name`、`pe`（倍）、`pe_ttm`（倍）、`pb`（倍）、`turnover_rate`（`%`）

### 国债与宽基估值的展示口径

- `bond_curve.date` 使用数据源实际曲线观察日，与 `ten_year_bond.date`（股票共同日历）和 `index_valuation.as_of` 分别展示，不交叉前填。
- `bond_equity_quadrant` 仅描述沪深 300 日涨跌与 10Y 收益率日升降同日次数分布，不表示资金流向、宏观因果或债券价格回报。
- 不得把 `observed_range.position_pct` 表述为历史分位数。
