# 使用示例

“帮我找出这份名单里需要补充刊号的条目。”

```sh
printf '%s' '{"queries":["Nature","0028-0836","Science"],"lang":"zh"}' | python3 scripts/journal123.py resolve_journals
```

其他标准输入示例（每行一个独立请求）：

- `get_journals` — `{"queries":["0028-0836"],"lang":"zh"}`
- `compare_journals` — `{"queries":["0028-0836","0036-8075"],"lang":"zh"}`
- `search_journals` — `{"q":"education","oa":true,"freeApc":true,"limit":5,"lang":"zh"}`
- `verify_journal` — `{"query":"0028-0836","url":"https://www.nature.com/nature/","lang":"zh"}`
- `match_manuscript` — 仅为虚构示例：`{"title":"城市绿化对沿海城市夏季高温的影响","lang":"zh"}`。先逐次征得同意，使用会员权限运行 `python3 scripts/journal123.py match_manuscript --consent`，仅通过私密标准输入传入脱敏内容，不写入命令参数。

## 批量补全表格

“用当前工作表 B 列刊号补全信息，保留原文件。”

先确认工作表和列，说明仅发送该列的刊名或刊号。经用户同意后安装可选依赖：

```sh
python3 -m pip install 'openpyxl>=3.1,<4'
python3 scripts/spreadsheet.py input.xlsx enriched.xlsx --column B --lang zh
```

首行为表头，默认当前工作表，可加 `--sheet Journals` 指定。输出必须是新文件；查看 `journal123.status`，仅精确命中补全字段。空白、公式、错误或无效单元格跳过，不计算公式。保留原件。
