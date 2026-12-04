# MarketVIX A股 Agent Skill（`marketvix-a-share`）

用 [MarketVIX](https://marketvix.org) 查 A 股已发布的收盘数据和财报估值。可免费查最新发布日期、股票代码和市场涨跌概览。下表四项深度查询可使用 Pro 配额，也可经用户确认后通过支付宝 HTTP 402 按次付费。

## 包含能力与定价

| 服务 | 接口路径 | 按次价格 | 一次调用可获得什么 |
| --- | --- | --- | --- |
| **市场快照** | `/api/agent/v1/market-snapshot` | `¥0.50 / 次` | 期权隐含与实际波动率、期限结构、认沽／认购比（PCR）、期指基差及其历史分位、期货席位与两融变动。 |
| **收盘复盘** | `/api/agent/v1/close-review` | `¥0.30 / 次` | 指数涨跌、市场广度与历史分位、涨跌停与连板梯队、11 个一级行业轮动和活跃股。 |
| **个股财报估值** | `/api/agent/v1/stock-valuation` | `¥0.80 / 次` | 按行业与盈利阶段选用同业 PB/ROE、周期 PE、现金流折现（DCF）等模型，返回估值区间、模型权重与取舍理由、可比同业及财报风险提示。 |
| **国债曲线与宽基估值** | `/api/agent/v1/macro-rates-valuation` | `¥0.15 / 次` | 3 个月至 30 年国债收益率、期限利差、近 20 日股债四象限，以及四大宽基指数的 PE、PB 和换手率。 |

## 安装方式

### 方式 A：在对话中读取官网 Skill

如果你的 AI Agent 能读取网页并发送 HTTP `POST` 请求，可以直接把下面的指令发给它。按次付费时还需启用支付宝 AI 付，并由你确认付款。
> 请先阅读 https://marketvix.org/skill.md 并按其中规范执行，帮我用 MarketVIX 查一下最新一期的 A 股收盘复盘（或指定个股估值）。

### 方式 B：安装为本地 / 平台 Skill（一次安装，长期自动触发）
- 将包含本 README 与 `SKILL.md` 的整个 `marketvix-a-share/` 目录复制到你的 Agent Skills 目录（例如 `~/.openclaw/skills/marketvix-a-share/` 或 `~/.claude/skills/marketvix-a-share/`）。不安装 Skill 也可以连接 `https://marketvix.org/mcp`：3 个免费探针无需账号，4 个深度工具需在期 Pro Key，详见 [Remote MCP 与会员 Key](SKILL.md#remote-mcp-与会员-key)。
- **前置付款能力**：按次付费需在 Agent 侧启用支付宝官方 AI 付能力（如 `alipay-payment-skill` / `@alipay/agent-payment`）。

## 数据更新时间说明（重要）
所有数据均为**日频收盘与历史财报客观统计**，**非实时盘中行情**：
- **个股财报多模型估值**：交易日北京时间 **`20:45`** 后更新当日快照
- **衍生品情绪与收盘复盘**：交易日北京时间 **`21:00`** 后更新当日数据
- **两融余额分项**：次交易日北京时间 **`09:10`** 补充

在晚间更新完成前查询 `"latest"`，系统会返回上一已发布交易日数据，并在支付前的 HTTP `402` 响应中通过 `data_as_of` 与 `update_schedule` 明确提示。

个股估值报价分别标明**收盘行情交易日**和**快照版本日期**；财报截止期在付费结果中单列。扫码、授权和简报排版视客户端而定。字段单位、评级和股息回购口径见[接口字段参考](references/api-schema.md)。

## 查看报告

四项深度服务均返回可在聊天中阅读的 Markdown 简报。支持本地文件的客户端还可从同一份响应生成独立 HTML。

将[完整 Skill 包](https://marketvix.org/marketvix-a-share.zip)解压，或使用仓库内的 Skill 目录。四个服务都可以从已交付的数据生成报告。按接入方式准备 `response.json`。

- **REST**　保存完整的成功响应，或单独保存其中的 `content` 对象。
- **MCP**　从成功的 `tools/call` 原始响应中取出 `result.content[0].text`，将这段文本直接保存为 JSON 文件。

在 Skill 目录中运行以下命令。

```text
node scripts/render-report.mjs response.json report.html
```

在桌面查看对照表，在手机查看分组卡片。原个股估值命令 `render-valuation-report.mjs` 仍可使用。

## 合规说明与官网权益
- 本 Skill 所调用接口仅提供公开市场历史与收盘客观统计参数测算，不构成任何证券投资建议。
- 四项服务按次各调用一次合计 `¥1.75`。网页交互图表和 Pro 会员权益见 <https://marketvix.org/membership>。
