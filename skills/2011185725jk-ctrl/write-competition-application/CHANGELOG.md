# Changelog

## v11.2.0

- 新增挑战杯、国创赛、数学建模、CFA 四个作品选读专题，提供整组材料的阅读顺序、原始来源和独立地址。
- 检索结果支持复制项目链接及原始出处。分享链接只包含公开记录编号。增加分享卡片、二维码海报和站点地图。
- 通过 `python scripts/quickstart.py` 离线生成带立体示意图的可编辑 Word 教学案例。示例无需预先建库。
- 增加软件引用元数据、BibTeX 和使用反馈入口。软件引用与第三方作品出处分开。

## v11.1.0

- 重排中英文项目首页，将作品选读、安装、使用示例与资料范围分开。网页和离线检索共用同一套界面。
- 按赛事、年份、学校和题名归并 96 条资料，展示 85 个项目。答辩材料和技术文档可在同一条结果中打开。
- 支持学校简称、北邮作品编号、组合关键词以及赛事、年份和材料类型筛选。安装指令默认不包含选题，用户可选择带入当前检索。

## v11.0.0

- [网页版](https://2011185725jk-ctrl.github.io/write-competition-application/)可直接搜索 96 条公开资料。检索在浏览器内完成，GitHub 新增公开作品推荐入口。
- 新增北邮挑战杯决赛演示和技术正文节选、华科答辩稿、《夏小满》路演摘录和四篇挑战杯专题。另补入 5 份 CFA 全球冠军报告及 10 份演示材料。
- 支持从公开团队仓库、高校、团队网页和公众号文章追查附件。可按页或行保存选段。新增答辩阅读笔记，演示、讲稿和节选独立匹配。
- 手动核实旧任务时，请为完整 PDF 补写 `kind: "fulltext"`。未标注材料类型的 PDF 不再参与写作方案比较。

## v10.0.0

- 增加可离线检索和增量更新的本地案例库。九份国内名单提取 9,183 条项目线索，另收录 57 条展示与报道、16 份可下载全文的核对信息。第三方文件保存在本地。
- 根据赛事、国家、奖项级别、组别、写作类型和项目主题分开匹配全文与线索。输出可打开原件的匹配页并接入写作和排版分析。
- 增加主办方附件跟踪、公开报道摘录、Zenodo、arXiv 和 Europe PMC 题名检索。支持按使用间隔更新，保存文件摘要与修订历史。
- 改写中英文首页，提供可复制的上手指令、两个真实案例和单独的命令参考。修正评分字段留空干扰写作类型判断的问题。

## v9.0.0

- 对已下载 PDF 和 DOCX 提取带位置的论证、图表和版式线索。核对奖项、去除重复文字、区分级别和组别。保留样本分歧和未采纳理由。
- 增加八类写作方案、新稿整节排序、优先图种、原图复核记录、版面建议与当届限制检查。支持关闭分析及保留固定模板。
- 新增多层立体结构渲染、工程样页和数模练习。增加三篇中国数模作品的带出处局部笔记，以及日本两届政府奖原件分析示例。仓库不收录往届论文原件。

## v8.0.0

- 增加从公开官网附件、开放图库和本地材料到原件文件夹、缩略图索引、Word 和 PDF 的完整示例。保留原有检索和离线工具。
- 新增下载主机限制、文件结构校验、来源与许可记录、像素门槛、重复与冲突检查。往届作品与模板单独保存。
- 根据项目关键词、段落和多语别名预选配图，支持看图后重排、点击图源、按印刷密度缩放和官方 Word 模板副本定点填充。
- 默认只处理可核对的来源。网络限制、缺少原件和不支持的模板需另行处理。自动预选与结构检查都需要实际复核。

## v7.0.0

- 扩展到全球竞赛和奖项。增加英文说明、赛制指南、原文别名与跨语言检索短语。新工作区不预设交付 Word 文件。
- 可读取指定官网或离线页面的材料链接，按需归档公开 PDF。跨 7 个来源查找论文、数据、参赛代码、文本和图像，合并来源并生成可筛选的本地中英文目录。
- 本地找图增加 Office 图片说明、相同预览分组、拉丁重音归一化、多词交集、排除词、来源和宽度筛选。旧索引应重建。
- 根据实际规则自查 CSV、ZIP、文本、图像、字节上限和带时区偏移的截止时间。保留原 Word 工作流。

## v6.0.0

- 分开单段润色、评审改稿、找图和整稿验收。增加带来源的历史评分表练习与审稿示例。
- 新增本地视觉索引、可选离线 OCR、原图定位、Openverse 和 Wikimedia Commons 元数据查询。
- 支持轴测分解示意图、等高对照图、可选投影及有效印刷分辨率检查。修复默认最多预览 60 页的问题。
- **兼容性** 旧版检查命令仍可运行。可提交状态另需工作区记录、PDF 和当前版本复核，见 references/workspace.md。无默认上传上限，网报字段按需配置。四象限图须明确坐标轴与数据，未知排版块会报错。

## v5.1.0 (2026-12-23)

- **扩展脱敏语料库至 37 份样本（新增“数媒创赛”双件套骨架）**：在 `references/empirical-lessons-and-patterns.md` 增补第 6 类骨架（作品申报书 + 设计说明书双件套）及缺陷 #11—#14（累计 PNG 媒体膨胀、全篇 `Normal` 假标题、重复长段与零起始编号、空白 `1×1` 占位框）；在 `references/competition-guides.md` 增补 5.1 数媒创赛适配参考；在 `references/visual-design-system.md` 增补色盲友好双编码原则。
- **强化版式审计 (`scripts/audit_docx_layout.py` v5.1)**：新增 `total_media_mb` / `png_over_0_8mb` 累计膨胀告警、`word_heading_style_count == 0` 无书签/无自动目录告警、`.0` 零起始二级编号告警、过滤代码行的重复长段检测，并修复 `<w:tab/>` 丢失导致漏检 Word 手工目录页码的缺陷。

## v5.0.0 (2026-12-23)

- **去 AI 模板味视觉设计规范 (`references/visual-design-system.md`)**：确立 60-30-10 中性纸墨配色与“视内容选图或打表”决策树，告别满屏单色实心绿/蓝表头与重复底色框。
- **扩展 8 类多色语义图表 (`scripts/generate_diagrams.py` v5.0)**：全面转向白底中性 + 语义多色（海蓝/靛灰/松绿/琥珀/砖红），新增 **`horizontal_bar_notes`**（痛点排行条形+响应注解图）、**`quadrant_matrix`**（2×2 竞争定位四象限气泡图）、**`risk_heatmap`**（3×3 风险概率—影响热力矩阵）。
- **升级编辑杂志风排版引擎 (`scripts/build_docx.py` v5.0)**：白底奢简封面、三线极简目录、淡灰大号章头、细竖线白底引语、无底色 KPI 数字条、语义 `numbered_list`，以及 **5 种独立表格风格**（`three_line` / `editorial_minimal` / `financial_ledger` 双底线负数砖红 / `matrix_badge` / `accent_header`）。
- **新增表格单调性审计 (`scripts/audit_docx_layout.py` v5.0)**：自动检测并告警同一文档过多数据表共用同一实心表头底色。

## v4.0.0 (2026-12-23)

- **新增视觉流程图与图表引擎 (`scripts/generate_diagrams.py`)**：原生支持 5 类 300-DPI 中文专业图表并自动继承文档主题配色（`eco_teal` / `academic_blue` / `innovation_red`）：`process_flow`（阶段工作流+产出胶囊）、`architecture_layers`（分层架构+实时反馈弧）、`ecosystem_cycle`（多方协同价值/数据流图）、`roadmap_gantt`（季度甘特与里程碑图）、`bar_line_chart`（分组/堆叠柱线统计图）。
- **升级视觉排版引擎 (`scripts/build_docx.py` v4.0)**：新增高级双段式章头 `chapter_header`、并排卡片网格 `card_grid`、居中定位横幅 `pull_quote` 与内联图表块 `diagram`；修复 `prepare_image_stream()` 返回 `str` 路径兼容 `python-docx`。
- **正稿纯净表达防线 (`scripts/validate_application.py` + `references/writing-and-fact-checking.md`)**：新增 AI 自指/免责性描述检测，提醒移除正稿中“本文件由 AI 生成 / 仅供参考 / 演示设定”等元表述，将核验与待补追踪统一归入内部清单。
- **修复编号审计误报 (`scripts/audit_docx_layout.py`)**：收敛 `SEC_NUM_RE` 避免纯财务小数（如 `18.00`、`105.00`）误报为跳过标题编号，并仅对 `>=3行且>=3列` 的数据表检查 `tblHeader`。

## v3.0.0 (2026-12-23)

- **新增政策符合性与配套材料模块 (`references/policy-compliance-and-forms.md`)**：覆盖政策响应四元闭环表、原创性/AI 使用披露承诺书（签章留白）、推荐汇总表核验口径、7 大类佐证材料目录册、网报系统 200/500/1000 字符速填包及行业专项合规自查卡。
- **基于真实脱敏语料库固化十大缺陷防线 (`references/empirical-lessons-and-patterns.md` + `scripts/audit_docx_layout.py`)**：自动检测文件体积超限（> 20 MB）、过大媒体、危险页边距（< 1.2 cm）、字体大杂烩、缺失 `tblHeader`/`cantSplit`、缺少 `keepNext`、标题跳号（如 `4.4 -> 4.6`）、重复标题（如 SWOT 重复）、标点混用、手工过期目录及文档属性残留。
- **升级排版与表单引擎 (`scripts/build_docx.py` v3.0)**：新增 `modern_clean` / `gb_official`（黑体+宋体）字体预设、安全页边距钳制（`>= 1.5 cm`）、Pillow 大图自动压缩（防超 20 MB），以及 3 类配套表单组件：`signature_block`（空白签章框）、`checklist`（合规自查表）、`field_box`（实时字数校验速填框）。
- **扩展合规校验 (`scripts/validate_application.py` + `scripts/init_workspace.py`)**：新增 `--max-mb`、`--policy-alignment`、标题跳号/重复检查及 `06_compliance/` 工作区初始化模板（`policy-alignment.csv`、`portal-fields.json`）。

## v2.0.0 (2026-12-23)

- **通用多 Agent 与 GitHub 开源化**：移除单一工具链私有命名，新增 `README.md`、`LICENSE` (MIT)、`requirements.txt`、`.gitignore`、`examples/` 及打包校验脚本 `scripts/pack_skill.py`。
- **新增无模板专业排版引擎 (`scripts/build_docx.py`)**：支持三套主题配色（`eco_teal` / `academic_blue` / `innovation_red`）、封面页、目录指引页、KPI 指标卡片、提示框、防跨页断行表格（`tblHeader` + `cantSplit`）、高清插图题注、自动 `PAGE/NUMPAGES` 页码与盲审元数据清理。
- **新增跨平台 PDF 预览渲染器 (`scripts/render_pdf_preview.py`)**：优先调用 LibreOffice，Windows 下自动回退 Microsoft Word COM，并使用 `pymupdf` 切分逐页 PNG 供视觉验收。
- **多后端 PDF 工具层 (`scripts/pdf_utils.py`)**：`ingest_materials.py` 与 `validate_application.py` 自动兼容 `pymupdf`、`pypdf` 与 `pdfplumber`，不再因缺少单一库直接报错。
- **修复 OOXML 换行吞并问题 (`scripts/docx_xml_utils.py`)**：`set_paragraph_text()` 将 `\n` 正确转换为 `<w:br/>`；`fill_docx.py` 新增 `overridden_by_paragraph_locator` 诊断提示。
- **增强合规与盲审深扫 (`scripts/validate_application.py`)**：补充 `word/charts/*.xml`、`word/diagrams/*.xml`、`word/media/` 文件名及 **PDF 正文** 的匿名禁用词扫描；新增非空文档属性提示、AI 腔高频词 / 绝对化表述 / 常见标点错漏警告。
- **更新赛事参考 (`references/competition-guides.md`)**：补充 2026 届次变化提醒（如挑战杯第十五届主体赛奖级命名、国创赛“人工智能+”类别等，并强调以当届官方通知核验）。

## v1.0.0

- 初始版本：赛事工作区初始化、材料去重索引、模板解析填充、数字陈述提取与基础合规检查。
