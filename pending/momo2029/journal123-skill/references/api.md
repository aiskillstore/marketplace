# 工具与参数

在技能根目录用 Python 3.9+ 运行 `python3 scripts/journal123.py TOOL`，将 `TOOL` 替换为下表的工具名。通过标准输入传入一个 UTF-8 编码的 JSON 对象。Windows 将 `python3` 换成 `py -3 -X utf8`。除表格外无需额外依赖。也可使用已配置的 `https://journal123.com/mcp/public` 同名工具；一次请求只选一种方式。

脚本向 `https://journal123.com/api/v1/<tool>` 发送 POST 请求，正文不超过 64 KiB。仅从用户预设的环境变量 `JOURNAL123_TOKEN` 读取普通用户只读令牌（`journal:read`），使用 `Authorization: Bearer` 鉴权。不要在聊天或命令中填写令牌。成功时脚本输出 `data` 对象，失败时不打印响应正文。所有工具可选传 `lang`：`zh`、`en`、`es`、`pt`，不用的字段省略。

| 用途 | 工具 | 参数 |
|---|---|---|
| 识别刊名或刊号 | `resolve_journals` | `queries` 为字符串数组，匿名 1–10 条，会员 1–50 条，每条不超过 300 字符 |
| 查询详情与指标 | `get_journals` | 同上 |
| 对比期刊 | `compare_journals` | `queries` 优先用已确认的 ISSN，匿名 2–5 条，会员 2–10 条 |
| 核对官网 | `verify_journal` | `query` 为刊名或 ISSN，最多 300 字符；可附公开的绝对网址 `url`，仅 HTTP(S)，最多 2048 字符 |
| 按公开条件筛刊 | `search_journals` | 可选 `q`、`subject`、`publisher` 各不超过 300 字符；`country` 两位国家码；`oa`、`freeApc`、`summarize` 为布尔值；`maxUsd` 非负；`sinceYear` 为 1000 至次年的整数；`limit` 为 1–50 的整数。不得传入稿件内容 |
| 论文匹配 | `match_manuscript` | 仅会员，先按技能正文逐次征得同意。脱敏 `title` 最多 500 字符，可选 `abstract` 最多 10000 字符及 `lang`。命令行仅通过私密标准输入传内容，另加 `--consent`，不在 JSON 传授权字段。接口和 MCP 使用 `consent:true`。不得将稿件放入命令或历史记录 |

每日限额（按 UTC 计算，匿名/会员）：筛刊 30/200 次；识别、详情、对比和核对合计 60/500 条；匹配 0/5 次。遇到 429 立即停止，不更换身份绕过；401/403 在本地检查授权；400 修正参数。

## 如何解释结果

- `items` 的字段可能缺失或为空。`exact` 仅表示目录命中；`ambiguous` 需补充刊号；`conflict` 列明差异；`unmatched` 表示未找到。区分 `url` 详情页与 `homepage` 官网。多组对比须列出 `compareUrls` 全部链接，单组使用 `compareUrl`。对外分享前确认用户愿意公开刊单，链接不得包含稿件内容。
- `verify_journal` 单列 `urlStatus`：`recorded` 网址已收录；`same_host` 仅同域、未验证；`different_host` 域名冲突；`unknown` 证据不足；`not_checked` 未检查。
- 保留 `issn`、`name`、`publisher`、`country`、`oa`、`apcUsd`、`apcStatus`、`hIndex`、`mean`、`output` 的原始含义。`mean` 不是 JCR 影响因子。未知费用不能归入免费。
