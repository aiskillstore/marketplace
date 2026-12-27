# 非 Word 参赛文件的本地检查

Only encode rules you have verified for this event and round. The script reads structure and counts locally. It never submits, unpacks archives or runs entries. A pass still requires manual review.

先读当届原始任务书、示例提交和勘误。把**实际出现的限制**写进独立的 `entry.json`。未知项留待人工确认，勿照抄下方教学数值。清单和报告放在提交包之外。文件名相对清单所在目录，子目录用 `/`，不可越出该目录。

## 示例：比分预测 CSV

假设组织方要求恰好两条预测，表头依次为 `id`、`score`，提交 ID 集合与样例一致，行序不限。在同一文件夹放入三个 UTF-8 文件。

`sample.csv`

```csv
id,score
002,0
001,0
```

`submission.csv`

```csv
id,score
001,0.9
002,0.7
```

`entry.json`

```json
{
  "files": [
    {
      "path": "submission.csv",
      "kind": "csv",
      "columns": ["id", "score"],
      "rows": 2,
      "id_column": "id",
      "reference": "sample.csv"
    }
  ]
}
```

从该文件夹运行，将 `<skill>` 换成技能根目录。

```bash
python "<skill>/scripts/check_entry.py" entry.json --out report.json
```

上述文件会得到 `passed=true`、`rows=2` 和 `manual_review_required=true`。把 `001` 改为 `1` 就会报告缺少一个 ID、多出一个 ID。脚本保留前导零，也不会假设预测分值的取值范围。`--out` 可省略，指定时须用新路径。退出码 0 表示清单内结构检查通过，2 表示存在问题或无法检查。检查失败时勿复用旧报告。

## 清单可用项

每个文件都需 `path` 和 `kind`，都可指定 `max_bytes` 精确字节上限。只有文件大小限制时，例如检查短片大小，使用 `kind: "file"`。下列字段都填在对应文件对象中。

| kind | 可选字段 | 检查口径 |
|---|---|---|
| csv | `columns`, `rows`, `id_column`, `reference` | UTF-8 逗号分隔，检查表头和各行列数。columns 按顺序精确匹配，rows 不含表头。指定 ID 列才查非空、唯一。reference 需同名 ID 列，比较集合，不能验证行序或复合键。 |
| zip | `members`, `only_members` | members 是必需的完整文件名数组，区分大小写。only_members 为 true 时只允许列出的文件。忽略目录计数，拦截越界名称、重名和符号链接。仅读目录，不解压，不验证压缩内容完整性。 |
| text | `max_words`, `max_chars` | UTF-8 纯文本。按空白分词，字符按 Unicode 码点计数，含空格、标点、换行，CRLF 计两个字符，不计文件开头的 BOM。中文、泰语等不宜直接套用空白分词。 |
| image | `width`, `height`, `min_width`, `min_height`, `max_width`, `max_height` | Pillow 读取原始像素宽高，未应用 EXIF 旋转。若显示轴需互换，标记 display_axes_swapped。检查原图方向与平台实际呈现。 |

可在清单顶层与 `files` 并列加入 `"deadline": "2030-04-01T17:00:00+09:00"`。仅接受明确的 UTC 偏移或 Z。按正式截止日核对当地夏令时及原始时区，不能自行猜测时区。到达或超过该时刻会提示超时。以组委会服务器、延期通知和上传回执为准。

提交前另查许可、参赛资格、匿名、AI 使用要求、内容准确性、比赛平台接受的格式和计数方式。视频的时长、编码、字幕和音轨、图像的色彩及授权、代码能否复现均需另外检查。
