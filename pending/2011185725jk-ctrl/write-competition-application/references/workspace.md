# 整稿工作区与复核记录

以下命令从独立的项目工作区执行。把 `<skill>` 替换为已安装技能的绝对路径。单段润色无需运行整套工具。

## 组织原件

```bash
python <skill>/scripts/init_workspace.py . --competition "赛事全称" --edition "年份或届次" --stage "报送阶段" --track "赛道或类别"
python <skill>/scripts/ingest_materials.py 03_materials --recursive --out 03_materials/index
```

可用 `--region`、`--language` 和可重复的 `--deliverable` 指定适用地区、提交语言、文件或在线字段。新工作区不预设 Word 为必交文件。非 Word 参见[提交文件检查](entry-checks.md)。初始化只补缺失文件。原件放 `03_materials/`，通知与模板放 `01_requirements/`，往届标杆放 `02_benchmarks/`，禁止混作项目证明。文字索引不能替代[逐图核对](visual-research.md)。原始材料和检查报告均放在仓库以外。

## 整稿内部记录

1. `project-brief.json` 填上报阶段和真实的 `anonymous_review` 布尔值。若无赛道，明确记录“本赛事不分赛道”。盲审填 `constraints.forbidden_terms`。页数、总字符数与文件上限未规定时保留 null。`max_mb` 用 1024² 字节换算，命令行可覆盖。若系统按十进制 MB 限制，按实际字节换算。不同文件上限分别核对。
2. `requirements-matrix.csv` 每条规则有唯一 id、item、requirement、适用范围、mandatory（yes/no）、来源与具体 source_locator、status。资格、日期、AI、匿名、附件与签章分别查原件。已核实用 done，不适用用 not_applicable 并在 notes 写原因。未解决项保留 pending。`sources.json` 记发布主体、链接、日期和版本。
3. `evidence-ledger.json` 顶层 `{"facts":[]}`。每条有 id、statement、status，参照[事实示例](writing-and-fact-checking.md)。verified 需 `evidence_files`（相对台账路径，可附 `#page=3`）或 `source_urls` 数组，逐个打开核对原始记录。user_provided 保留归属，estimated 补 assumptions 和计算过程。missing/unverified 会报错。已从稿中撤回且不再使用的疑点移至内部待补清单，不可仅为消除报错修改状态。
4. `review-map.csv` 每行对应一个[评审追问](jury-review.md)。basis 用 official 或 diagnostic。只有官方明确给出的分值才进 points。source_locator 写评分表页码或诊断依据。section 指向成稿位置，claim 是改后句，evidence_ids 多个用分号。challenge 写反驳，decision 用 open（待处理）、supported（有直接证据）或 narrowed（已收窄到证据允许的范围）。脚本检查 ID 与记录完整性，人工核对证据是否支持结论。
5. 多节稿按需用 `section-blueprint.csv` 和 `metric-register.csv` 规划篇幅、指标和版本。`06_compliance/policy-alignment.csv` 有政策行就绑定证据。网报按当前要求填写 `06_compliance/portal-fields.json`，例如 `{"fields":[{"label":"项目摘要","max_chars":200,"text":"实际填报文本"}]}`。仅保留实际需要的字段，含标点、空格和换行计 Unicode 字符，最终再对照系统计数。不同匿名要求分开检查。正文总量检查统计非空白字符，可能包含页眉页脚，不能替代官方字数口径。

## 生成与复核

按[Word 流程](docx-workflow.md)填模板或生成文档。命令中的文件名用实际稿件替换。排版审计默认 20 MiB 是提醒阈值，按适用上限改 `--max-mb`。

```bash
python <skill>/scripts/extract_numeric_claims.py 05_output/application.docx --out 04_drafts/numbers.csv
python <skill>/scripts/audit_docx_layout.py 05_output/application.docx --out 04_drafts/layout.json
python <skill>/scripts/render_pdf_preview.py 05_output/application.docx --pdf 05_output/application.pdf --pages-dir 04_drafts/pages
python <skill>/scripts/validate_application.py 05_output/application.docx --workspace . --pdf 05_output/application.pdf --report 04_drafts/check.json
```

- `passed` 表示执行的自动检查没有硬错误。审阅所有 warnings、errors 和 submission_blockers。检查匿名图内文字、章印、二维码、批注、外链、文件名、提交包附件。未提供 PDF 或没有逐页看完时保留 pending。
- 对照原始材料复核正文中的主张、来源、计算与反例。核对当届资格、许可、附件和报送要求。确认 PDF 与 DOCX 同版，逐页检查断行、图题、文字、表格、留白和签章。完成一项才将 `review-status.json` 中对应的 content_review、numeric_consistency_review、policy_compliance_review、visual_review 设为 passed。把复核依据写进 notes。禁止用脚本批量盖通过。
- 核实后将本次报告 `metrics.review_fingerprint` 原样填入该记录的 `review_fingerprint`，执行下方命令。文件指纹用于发现换稿，覆盖稿件、渲染 PDF、已读取的规则和台账等输入及已登记的本地核验证据。它不能验证审阅行为、网页内容、未登记的材料或 PDF 来源。换稿后重做受影响检查。
- 旧版工作区可再次初始化补表。清理旧版预设的空网报示例，核对旧版 20 MB 预设。已有复核记录手工增加指纹字段。不要把自动生成报告里的旧状态当作当前结论。

```bash
python <skill>/scripts/validate_application.py 05_output/application.docx --workspace . --pdf 05_output/application.pdf --visual-review passed --final --report 04_drafts/final.json
```

`--final` 下只有 `submission_ready=true` 才返回 0。任何命令失败都不要沿用上次输出。该标记仅指本流程所需记录齐备，最终资格与提交以当届系统和人工审核为准。
