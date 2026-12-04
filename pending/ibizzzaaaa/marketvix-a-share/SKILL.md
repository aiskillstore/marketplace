---
name: marketvix-a-share
description: 查询 A 股日频收盘数据与财报估值。免费查发布日期、股票代码及涨跌概览。深度工具覆盖期权隐波与实际波动率、期限倒挂、持仓峰值行权价、PCR、期指基差与席位、两融，收盘涨跌停与行业轮动，国债曲线与宽基估值，以及按行业和盈利阶段选模的个股估值（PB/ROE、周期 PE、DCF 等），返回估值区间、模型权重及取舍理由。
metadata:
  version: "1.5.0"
  author: "MarketVIX"
  homepage: "https://marketvix.org"
  skill_url: "https://marketvix.org/skill.md"
  openclaw:
    category: "finance"
    requires:
      bins: ["curl"]
      tags: ["a-share", "marketvix", "volatility", "options", "futures", "bond-curve", "index-valuation", "valuation", "alipay", "402", "A股", "波动率", "收盘复盘", "国债收益率", "宽基估值", "财报估值"]
---

# MarketVIX A 股收盘统计与财报估值

按用户要查的内容选择下表中的接口。免费查询可核对最新发布日期、股票代码和涨跌概览。四项深度服务支持 Pro 会员配额或经用户确认后通过 REST 按次付费。

## Remote MCP 与会员 Key

远程 URL：`https://marketvix.org/mcp`（Streamable HTTP）。匿名可发现全部 7 个工具并调用 3 个免费探针。深度查询可在客户端安全请求头配置 `Authorization: Bearer <个人 Key>`，不要写入提示词或工具参数。Key 由在期 Pro 会员在 <https://marketvix.org/agents> 创建。同账号所有 Key、MCP 与 REST 共用北京时间每日 20 次深度查询，其中个股估值最多 10 次。超限不自动付费；如需按次购买，请先征得用户同意，移除 Authorization，按下述 REST 402 流程操作。

## 1. 服务路由总览（自然语言 → 端点）

| 返回内容 | 对应服务 | 请求地址 (`POST`) | 单价 | 支付宝 `service_id` |
| --- | --- | --- | --- | --- |
| 沪深300、上证50、中证1000期权隐波与 RV5/20/60、期限结构、持仓峰值行权价、PCR，期指基差 120 日分位、价仓象限、中信席位与两融变动 | **服务 1：市场快照** | `https://marketvix.org/api/agent/v1/market-snapshot` | `¥0.50` | `API_E2064642161241CF` |
| 指数涨跌、市场广度与历史分位、涨跌停、炸板与连板梯队、11 个一级行业轮动及活跃股 | **服务 2：收盘复盘** | `https://marketvix.org/api/agent/v1/close-review` | `¥0.30` | `API_C119E936D3F74F6A` |
| 按行业与盈利阶段选用同业 PB/ROE、周期 PE、现金流折现（DCF）等模型，返回估值区间、权重与取舍理由、可比同业、反向估值与财报风险提示 | **服务 3：个股财报估值** | `https://marketvix.org/api/agent/v1/stock-valuation` | `¥0.80` | `API_E1E97C27E20441A0` |
| 中国国债 3M–30Y 收益率及周/月变化、期限利差、近 20 日股债四象限、四大宽基指数 PE/PB 和换手率 | **服务 4：国债曲线与宽基估值** | `https://marketvix.org/api/agent/v1/macro-rates-valuation` | `¥0.15` | `API_D312386B06934147` |

> 若需多图联动浏览或高频深度研究（4 个接口各调用 1 次合计 `¥1.75/天`），可顺带提示用户站内 Pro 会员权益：<https://marketvix.org/membership>（网页端提供交互图表与无限次查询）。

### 1.1 免付费前置探针接口（无需支付 / 无需登录）

在发起付费调用前，Agent 可先调用以下免费接口核对发布日历、消歧股票代码或获取市场脉搏预览：

| 用途 | 请求地址 | 说明 |
| --- | --- | --- |
| 核对最新已发布交易日与更新节奏 | `GET https://marketvix.org/api/agent/v1/status` | 返回各模块有效交易日、更新节点与可用端点清单（亦支持 `POST`） |
| 按简称/代码检索并消歧 A 股标的 | `GET https://marketvix.org/api/agent/v1/stock-search?q=茅台` | 支持 2 字以上简称或 3 位以上数字前缀，最多返回 5 只候选标的（亦支持 `POST` JSON `{"q":"..."}`） |
| 获取极简收盘市场脉搏预览 | `GET https://marketvix.org/api/agent/v1/pulse-preview` | 仅返回最新/指定交易日简短状态标签、2 个代表指数与涨跌概览（亦支持 `POST`） |

> 机器可读发现入口：OpenAPI 3.1 规范见 <https://marketvix.org/openapi.json>，RFC 9727 API Catalog 见 <https://marketvix.org/.well-known/api-catalog>，一站式完整说明见 <https://marketvix.org/llms-full.txt>。

---

## 2. 请求参数与输入规范

所有接口统一使用 `POST`（亦兼容 `GET` 查询参数），请求头固定包含 `Content-Type: application/json`。

### 2.1 服务 1（`market-snapshot`）、服务 2（`close-review`）与服务 4（`macro-rates-valuation`）
```json
{
  "date": "latest"
}
```
- `date`：可选，默认 `"latest"`（自动对齐最新已发布有效交易日）；支持 `"YYYY-MM-DD"` 查询历史已发布交易日。

### 2.2 服务 3（`stock-valuation`）
```json
{
  "symbol": "600519.SH"
}
```
- `symbol`：必填（亦兼容参数别名 `code`、`stock_id`、`stock`、`ticker`、`name`、`query`）。支持完整代码（`600519.SH`）、交易所前缀（`sh600519`）、6 位数字代码（`600519`）、精确股票简称（`贵州茅台`）或 2 字以上唯一命中简称关键词（如 `影石` → `688775.SH`）。
- 若未提供、无法识别或命中多只候选股票，服务端会在**收费前**直接返回 `400`（附带 `required_params` / `examples` / `candidates` 候选列表）或 `404`（附带 `hint` / `examples`），不会产生账单或扣款。

---

## 3. 日频更新边界与防误解规则（必读）

1. **全量数据均非盘中实时行情**（`is_intraday: false`）：
   - **个股财报多模型估值（服务 3）**：每个交易日收盘后 **北京时间 `20:45`** 后更新当日快照。
   - **衍生品情绪统计（服务 1）、收盘复盘（服务 2）与国债曲线宽基估值（服务 4）**：每个交易日收盘后 **北京时间 `21:00`** 后更新核心日频数据。
   - **两融余额分项（服务 1）**：因交易所披露节奏，于 **次交易日北京时间 `09:10`** 补充最新两融。
2. **盘中或晚间更新前调用**：
   - 在当日 `20:45` / `21:00` 前请求 `"latest"`，接口会返回**上一已发布交易日**的数据。
   - 收到 HTTP `402` 响应时，务必读取响应体中的 `data_as_of`、`is_intraday` 和 `update_schedule`。若用户明确要求查询“今日收盘”，但当前 `data_as_of` 仍是上一交易日，应在发起付款前向用户说明实际返回日期并确认是否继续。

---

## 4. 标准调用与支付宝 HTTP 402 支付闭环

严格按以下 4 步执行，禁止跳过校验或伪造凭证：

1. **发起未授权前置请求（获取校验结果或 402 账单）**：
   - 使用 `curl` 或 HTTP 客户端向目标端点发送 `POST`，带上 `Content-Type: application/json` 与 JSON 请求体。
   - 若返回 `400` / `404` / `503`：直接向用户解释参数错误、日期尚未发布或候选股票名称，**不要进入支付步骤**。
2. **核对 HTTP 402 报价响应**：
   - 响应头包含 `Payment-Needed`（Base64URL 编码的 RSA2 签名账单），响应体 JSON 包含：
     - `out_trade_no`、`amount`、`goods_name`、`resource_id`、`service_id`
     - `data_as_of`、`is_intraday`、`update_schedule`。服务 3 用 `resolved_stock` 核对标的，分别展示“收盘行情截至 `trade_date`（即 `data_as_of`）”和“快照版本日期 `snapshot_version_date`”；不要从 `snapshot_version` 推断收盘日。报价、扫码或授权的具体画面由客户端决定。
3. **转交支付宝 AI 付工具完成付款**：
   - 调用当前环境中已安装并授权的支付宝 AI 付工具或技能（如 `alipay-payment-skill`、`@alipay/agent-payment` / `alipay-bot` 对应的 MCP 或 CLI 402 流程）处理该 `402` + `Payment-Needed` 响应。
   - 若环境未安装买方支付工具，清晰提示用户启用支付宝 AI 付技能后重试；**绝不跳过支付、绝不跨日期/跨股票/跨接口复用 `Payment-Proof`**。
4. **携带 `Payment-Proof` 重试同一请求**：
   - 用户完成扫码或免密授权获取 `Payment-Proof` 后，向**完全相同的 URL**、使用**完全相同的请求体**附带请求头 `Payment-Proof: <token>` 再次请求。
   - 服务端核验并完成履约确认（`alipay.aipay.agent.fulfillment.confirm`）后，返回 HTTP `200`、响应头 `Payment-Validation` 以及 JSON 字段 `content`。

---

## 5. 结果整理与合规红线

1. **优先完整输出 `content.report_markdown` 并附上可视化报告链接**：
   - 四个深度接口在 HTTP `200` 响应中均已返回结构化投研简报 **`content.report_markdown`**，同时顶层附带本订单专属的 **`report_url`**（在线响应式 HTML 图表报告）与 **`card_svg_url`**（高清矢量摘要卡片，SVG）。
   - 请按 `presentation_instruction` 完整呈现 `content.report_markdown` 中的全部关键章节与表格（包括服务 3 的入选模型权重/选用理由/可比同业明细/DCF 关键参数、已排除模型及排除依据、反向估值、4 年/5 季财报与红黄灯；服务 2 的近 60 日分位、11 行业轮动集中度以及期权/期指/两融跨市场交叉验证；服务 4 的 8 期限中债曲线与周/月 BP 变化、近 20 日股债四象限及四大宽基估值），**不要仅压缩为两行摘要**，并在回复结尾或开头附上 `report_url` 与 `card_svg_url` 供用户点击查看。
   - **字段与口径补充说明**：
     - **服务 1 · 市场情绪**：页头标出 `as_of`；上证 50 / 沪深 300 / 中证 1000 对照「隐波 % / 20 日实波 % / 差值（pp）」；两融单列自身数据日，PCR 按倍数展示。
     - **服务 2 · 收盘复盘**：页头标出 `trade_date`；上涨占比日变动标「百分点」；跨市场衍生品板块中的两融观测日通常为 `T-1`，需单独标明，不可混标为当日收盘数据。
     - **服务 3 · 个股估值**：用 `content.trade_date` 标注收盘行情日、`report_end_date` 标注财报期末；`valuation_range.stance` 为二级综合结论，`rating_l1` 仅作一级初筛参考；`field_units` 中 `ratio` × 100 加 `%`，`percent` 原值加 `%`，`multiple` 加 `x`；`total_shareholder_yield` 仅指股息率与回购收益率合计（不含股价涨跌）。
     - **服务 4 · 国债曲线与宽基估值**：收益率曲线 8 期限（`3m`–`30y`）单位为年化 `%`，周/月变动与 `10y_1y`/`30y_10y` 期限利差单位为 `BP`（`1 BP = 0.01 个百分点`）；`observed_range.position_pct` 仅为观察窗极值位置，不代表历史分位数；`bond_equity_quadrant` 仅描述沪深 300 涨跌与 10Y 收益率升降同日分布，不代表资金流向、宏观因果或债券价格回报；宽基估值按 `index_valuation.as_of` 单独标明日期。
     - **离线本地渲染**：若客户端支持本地脚本，可运行 `node scripts/render-report.mjs response.json report.html` 生成离线 HTML；在线版本亦可直接访问 `report_url`。需要离线脚本时可下载 [完整 Skill 包](https://marketvix.org/marketvix-a-share.zip)。
2. **严禁越界表述（红线）**：
   - 严格保持客观统计与参数测算口吻；**严禁**给出主观买卖方向判断、操作指令或确定性目标价预测。
   - 每次回答末尾均需保留接口返回的 `disclaimer` 客观免责声明，并明确标注实际交易日 `as_of` / `trade_date`（非实时盘中行情）。
3. **字段参考**：若需确认任意字段准确含义，按需查阅 [references/api-schema.md](references/api-schema.md)。
