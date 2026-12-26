# 官方 Word 模板填充、从零排版与版式验收

## 目录

1. 模板优先级与备份
2. 路径 A：官方模板填充（`fill_docx.py`）
3. 无占位符表格与复杂 Word 结构
4. 路径 B：从零生成排版 DOCX（`build_docx.py`）
5. 排版、图表与附件
6. 盲审、元数据与跨平台渲染验收

## 1. 模板优先级与备份

优先级：用户本校当届正式通知附件 > 当前报送省赛当届附件 > 全国当届附件（按具体字段适用范围判断）> 当届官方结构说明 > 往届官方附件 > 自主排版生成版。

永远把下载的原始附件只读保存或备份在 `01_requirements/`，输出到 `04_drafts/` 或 `05_output/`。不要直接覆盖模板。

模板格式处理：

- `.docx`：直接用 `inspect_docx.py` + `fill_docx.py` 处理。
- `.doc`：用 Word 或 LibreOffice 另存为 `.docx`，打开后核对表格列宽、合并单元格、页眉页脚、字体和分页。不要假装 `.doc` 改后缀就是 `.docx`。
- 只有 PDF 表格：优先寻找官方 Word 原件；确实只有 PDF 时，可用 `build_docx.py` 或 `python-docx` 重建等结构 DOCX，并在交付说明中写明“根据官方 PDF 重建，非原始 Word 模板”，逐项核对合并单元格、字段说明和签章框。
- 官方仅要求在线系统填报而不要求上传申报书时，按系统字段字数输出纯文本填报稿，不硬塞厚计划书。

## 2. 路径 A：官方模板填充（`fill_docx.py`）

脚本直接处理 OOXML 的 `w:p` 段落文本，覆盖正文、表格内段落、文本框以及常见页眉页脚/脚注部件，并原样复制 DOCX 中其他部件。文本中的 `\n` 会自动转为 OOXML `<w:br/>` 软换行，避免 Word/LibreOffice 把换行吞成空格。

注意限制：
- 占位符替换保留前后文字的混合格式，即使 Word 把标记拆成多个 run，填入内容也沿用标记起始格式。整段定位替换会沿用首个 run 的格式。复杂域、分页符、嵌套文本框请在填后核对。
- 不会自动更新目录页码、分页、图片或 Word 内容控件属性。

步骤：

```bash
python <skill-dir>/scripts/inspect_docx.py template.docx --out inspection.json --text-out template.txt --include-empty
```

`locator` 形如 `document:p[12]`（正文）或 `header1:p[3]`（页眉），编号来自该 XML 部件内所有 `w:p`（含表格段落）。模板改动后定位符失效，必须重新检查。

`content-map.json` 示例：

```json
{
  "replacements": {
    "project_name": "基于光谱检测的果蔬新鲜度快速评估系统",
    "team_size": "5"
  },
  "paragraphs": {
    "document:p[8]": "第一行内容\n第二行内容"
  }
}
```

运行填充：

```bash
python <skill-dir>/scripts/fill_docx.py template.docx output.docx --mapping content-map.json
```

脚本退出码：`0` 表示无未知定位符且无遗留 `{{...}}`（除非 `--allow-unresolved`）；`2` 表示存在诊断项，仍会生成 `.fill-report.json` 供排查。如果某段落同时被 `replacements` 和 `paragraphs` 命中，报告里的 `overridden_by_paragraph_locator` 会提示。

## 3. 无占位符表格与复杂 Word 结构

官方申报书常见“左侧固定标签，右侧空白单元格”。用 `inspect_docx.py` 的 `in_table` 与文本顺序确定右侧目标段落，不要仅凭索引猜测相邻关系。绝不删除表格边框，也不要把合并单元格拆散。

遇到以下情况，改用精准 OOXML / `python-docx` 脚本在副本上编辑：

- `w:sdt` 内容控件、复选框、下拉框或文档保护。未知密码不尝试破解，请用户提供可编辑模板。
- 旧式表单域 `FORMTEXT`、宏模板 `.docm`、嵌入 OLE 对象。保留未知部件，不将其丢弃。
- 需动态新增多段正文、复制官方表格行、插入图片或复杂表头。

修改后验证：`ZipFile.testzip()` 校验压缩包完整，用 Word/LibreOffice 能正常打开。

## 4. 路径 B：从零生成排版 DOCX（`build_docx.py`）

当没有官方固定 `.docx` 模板（例如长篇商业计划书、创新项目报告或演示示例）时，先构建结构化 `build-spec.json`，再运行：

```bash
python <skill-dir>/scripts/build_docx.py build-spec.json output.docx
```

内置特性：
- **去模板化画报级视觉系统**（详见 `references/visual-design-system.md`）：75–80% 中性白/墨黑/冷灰主导，按章节语义分配多色强调（蓝/靛/松石/赭黄/陶土），告别单一主题色“绿表铺满全文”。
- 三套克制配色主题：`eco_teal`（生态/绿色/农林）、`academic_blue`（学术/工科/大挑）、`innovation_red`（红旅/文创/社会治理），并支持白底画报封面（`cover_style: "editorial_white"`）。
- 两套统一字体预设（避免“字体大杂烩”）：`modern_clean`（微软雅黑）与 `gb_official`（黑体标题 + 宋体正文，适合承诺书与正式配套表）。
- **五种混排表格样式**（`style` 字段）：`three_line`（学术三线表，默认）、`editorial_minimal`（无竖线极简杂志表）、`financial_ledger`（会计双底线财务表，负值自动陶土红高亮）、`matrix_badge`（带语义徽章的状态矩阵）、`accent_header`（深色表头重点表，全文建议 ≤ 1–2 张）。
- 安全页边距守卫（自动钳制 `>= 1.5 cm`，防止类似 `0.5 cm` 打印裁切），以及可选 Pillow 大图自动缩放压缩（`max_image_px: 2200`）以控制 DOCX/PDF 低于常见 **20 MB** 上传上限。
- 封面页（独立无页眉页脚）、极简目录指引页、自动 `PAGE`/`NUMPAGES` 页码。
- 所有表格默认 `tblHeader`（跨页重复表头）与 `cantSplit`（防单行截断），行数 `<= 6` 的短表整体 `keep_with_next` 防单行悬挂，标题强制 `keep_with_next`。
- 当 `anonymous_review: true` 时自动清空 `author`/`last_modified_by`/`title`/`subject` 等文档属性。

支持的 `blocks` 类型：

| `type` | 关键字段 | 用途 |
|---|---|---|
| `heading1` / `heading2` / `heading3` | `text` | 三级标题，含细线装饰与防孤行 |
| `paragraph` | `text`（支持 `**加粗**`）, `indent`, `size`, `line_spacing` | 正文段落 |
| `bullets` | `items` | 要点列表 |
| `numbered_list` | `title`, `items: [{title, text}]`, `accent` | 无底色边框序号列表（替代满屏绿框要点） |
| `callout` | `title`, `text`, `tone` (`info`/`warn`) | 左竖线中性说明框 |
| `kpi_row` | `items: [{value, label, note, accent}]` | 极简中性指标带（顶部细色条，无重底色） |
| `table` | `caption`, `headers`, `rows`, `widths`, `aligns`, `note`, `font_size`, `style` | 五种风格数据表/财务表/合规表 |
| `chapter_header` | `num`, `text`, `subtitle`, `accent` | 杂志风无底框章头（大号浅序号 + 章节英文 + 底线） |
| `pull_quote` | `label`, `text`, `accent` | 留白大字核心定位引语（左侧细强调线） |
| `card_grid` | `cols`, `items: [{tag, title, text, highlight, accent}]` | 语义多色卡片网格（痛点卡 / 创新优势卡） |
| `diagram` | `width_cm`, `caption`, `spec` | 内联生成 300-DPI 语义多色图表（`isometric_layers` / `process_flow` / `architecture_layers` / `ecosystem_cycle` / `roadmap_gantt` / `bar_line_chart` / `horizontal_bar_notes` / `quadrant_matrix` / `risk_heatmap`） |
| `figure` | `path`, `width_cm`, `max_height_cm`, `caption`, `source`, `alt`, `depth` | 等比适配页面，按 EXIF 方向摆正，静态位图重新编码并移除元数据，depth 可选原生浅阴影 |
| `figure_pair` | `items` 含两组 figure 参数，外层可用 `caption`, `source`, `depth`, `max_height_cm` | 一行等高对照，原图比例不变，防跨页，图注和来源为可编辑文字 |
| `field_box` | `label`, `max_chars`, `text` | 报名系统短文本速填框（自动统计并标红超限字符） |
| `checklist` | `caption`, `items: [{status, item, detail, note}]` | 政策/行业合规自查表（`ok`/`warn`/`pending`） |
| `signature_block` | `cols`, `items: [{role, line, date}]` | 空白签字与盖章框（严禁伪造签章） |
| `page_break` | 无 | 手动分页 |

版式审计脚本 `audit_docx_layout.py` 会额外统计 `solid_header_fills`，若发现全文多张表格重复使用同一实色深色表头，会输出“表格风格单调”警告，提示按内容改绘为图表或切换三线表/极简表/财务账表。

## 5. 排版、图表与附件

- 图片路径相对构建 JSON 解析。检查图中细字和签章，原始证明文件单独保留。图像插入与立体示意详见[视觉规范](visual-design-system.md)。
- 有官方格式规定时以规定为准；不要为了“设计感”擅自改变官方申报书字体、行距和页边距。
- 图片直接嵌入 DOCX（非外链），建议 300 DPI，宽度不超页边距，图题在下、表题在上，编号连续。
- 附录按官方顺序排列并加证据索引表；文件超限时优先压缩图片分辨率并复核印章/签字清晰度。

## 6. 盲审、元数据与跨平台渲染验收

### 6.1 盲审深度扫描

`validate_application.py` 会自动扫描：
1. 正文、表格、页眉页脚、脚注、尾注中的 `forbidden_terms`。
2. `docProps/*.xml`、`word/comments*.xml`、`word/people.xml`、`word/charts/*.xml`、`word/diagrams/*.xml` 中的 `forbidden_terms`。
3. `word/media/` 嵌入媒体文件名中的 `forbidden_terms`。
4. 传入 `--pdf` 时扫描 **PDF 正文和 PDF 元数据** 中的 `forbidden_terms`。
5. 当 `anonymous_review: true` 时提示仍非空的作者/单位文档属性。

仍需人工核对图片内部像素（校徽水印、实验设备铭牌、合同印章、照片背景）与附件压缩包文件名。

### 6.2 渲染导出与逐页视觉验收

运行：

```bash
python <skill-dir>/scripts/render_pdf_preview.py output.docx --pdf preview.pdf --pages-dir preview_pages/
```

脚本按 **LibreOffice → Windows Microsoft Word COM** 顺序导出 PDF，并使用 `pymupdf` 将每一页渲染为 PNG 供逐页查看。

逐页检查清单：
1. 封面字段对齐，无压字；日期与编号格式正确。
2. 目录与实际章节顺序/页码一致。
3. 表格无横向越界、右侧裁切、固定行高遮字或跨页错位。
4. 图片不变形、不模糊、中文无方块乱码；图题与图不分家。
5. 页眉页脚不遮挡正文；页码连续且首页已按要求隐藏。
6. 无意外空白页、孤立标题或末尾仅剩一两行的失衡页面。
7. 签章页留白充足且不跨页。

环境无渲染工具或未逐页查看时，保持 `--visual-review pending`，明确声明“未完成渲染级分页验收”。只有逐页检查全部通过后才传 `--visual-review passed`。
