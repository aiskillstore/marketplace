# 安装、示例和开发命令

[返回首页](../README.md) · [本地案例库](case-library.md)

下面的命令在仓库根目录执行。日常使用直接向助手描述任务即可。

## 有哪些来源

[赛事目录](competition-sources.json)内置 **40 个赛事或平台入口、71 条相关资源记录，分为 14 类**。例如中国大学生数学建模竞赛、巴西信息学奥赛、FIRST、Kaggle、非洲工程创新奖、日本优良设计奖、戛纳电影节、世界中学生辩论锦标赛和 WorldSkills。目录不限定可查赛事，未收录的比赛可用原文名称和官网继续查。工具提供 14 种语言的检索短语，不自动翻译赛事名称。

- **主办方材料**。从主办方页面发现获奖稿、参赛表和模板附件，保存可获取的 PDF、DOCX、PPTX、XLSX。按内容校验文件，保留来源、版本线索和 SHA-256。
- **外部素材**。Crossref 查期刊记录，DataCite 查数据集，GitHub 查公开竞赛代码线索，Internet Archive 查档案文本，Openverse、Wikimedia Commons 和 NASA 查图片。选用哪些来源由任务决定。
- **自己的材料**。从本地图片、Word、演示文件和 PDF 找图，保留原始位置、周边文字和图片说明。支持可选 OCR、包含和排除关键词、宽度筛选及相同预览分组。
- **交付**。自动挑选与段落匹配的高清图，等比排版并附图源。可生成独立 Word 和 PDF 草稿，或在核对模板后定点填写 DOCX 副本。遇到授权不明、模板不匹配或没有原件的情况，保留缺口记录。

## 手动安装和快速体验

保留 Antigravity 使用的 `SKILL.md`，附 Codex 界面元数据。将整个仓库放入你的 Agent 支持的技能目录。下例使用项目级路径。已有克隆在确认本地改动后可用 `git pull --ff-only` 更新。Python 工具建议使用 3.10 以上版本和独立虚拟环境。

```bash
git clone https://github.com/2011185725jk-ctrl/write-competition-application.git .agents/skills/write-competition-application
cd .agents/skills/write-competition-application
python -m pip install -r requirements.txt
```

### 直接试用作品分析和立体排版

```bash
python scripts/prepare_submission.py examples/engineering-job.json --offline --out ../engineering
python scripts/prepare_submission.py examples/modeling-job.json --offline --out ../modeling
python scripts/prepare_submission.py examples/study-awards.json --materials-only --out ../study
```

前两条离线运行，分别展示工程立体图和数模章节排序。第三条从日本统计中心获取两届政府奖作品，按正式出处和文件摘要核对样本。查看[分析流程和样例说明](award-learning.md)。PDF 渲染需要 LibreOffice 或 Windows Word，只有 Word 需求可加 `--no-pdf`。每次用空目录。

### 下载原件并排成 Word

```bash
python scripts/prepare_submission.py examples/heat-island.json --out ../heat-practice
```

[城市热岛练习](../examples/heat-island.json)会从主办方下载一篇公开的往届获奖论文，并按温度剖面、城市地形两个图位检索高清图。默认核查长边至少 1600 像素、短边至少 900 像素。程序用中英文关键词、说明和尺寸预选，Agent 看原图后再决定采用。网站可用性与结果随时间变化。PDF 和逐页预览需要 LibreOffice 或 Windows Word。

- 只下载素材可加 `--materials-only`。核对 `files/`、`index.html` 和 `manifest.json` 中的来源、用途与文件摘要。
- 更换为自己的项目时，由 Agent 创建任务配置。参见[官方模板示例、图库选择、离线重排和字段填报](auto-production.md)。公开原件只在项目私有目录保存。下载校验无法替代许可核对或安全审查。

### 目录与其他工具

**离线体验**。在仓库根目录生成可搜索的赛事目录，用浏览器打开 `dist/library.html`。收藏仅保留在当前页面，关闭前导出。

```bash
python scripts/competition_sources.py --out dist/events.json
python scripts/collect_materials.py --include dist/events.json --out dist/library.json --html dist/library.html
```

**联网搜集**。只发送明确给出的公开关键词。使用不同语言可重复指定 `--public-query`。不要把未公开的项目名、代码、个人信息或私有链接作为关键词。网络、地区和服务限流会影响结果，失败和零命中分别记录。

```bash
python scripts/collect_materials.py --providers crossref datacite github archive openverse commons nasa --public-query "urban heat island" --limit 5 --out dist/heat.json --html dist/heat.html
```

**检查提交文件**。按当届要求填写清单，参见[非 Word 检查示例](entry-checks.md)。支持 CSV 表头、记录数和 ID 集合，ZIP 成员，图片像素，文本词数和字符数，文件字节数及带 UTC 偏移的截止时间。内容、资格、署名和平台是否接受仍需复核。

## 中文申报书与立体图文

用[评审改稿示范](jury-review.md)把评分项落实到正文与证据。填写[官方 Word 模板](docx-workflow.md)或生成自主版式。图像先按[识图流程](visual-research.md)复核。图中是虚构教学示例。文字和表格可编辑，分层示意图由 [JSON](../examples/depth-demo.json) 重绘。

<details>
<summary>查看读码工位的立体分解图示例与生成命令</summary>

<p align="center"><img src="../examples/depth-demo.png" alt="读码工位的分层轴测图和测试对照表" width="620"></p>

```bash
python scripts/build_docx.py examples/depth-demo.json dist/demo.docx
python scripts/render_pdf_preview.py dist/demo.docx --pdf dist/demo.pdf --pages-dir dist/pages
```

导出 PDF 需 LibreOffice 或 Windows Word。中文图表需要可用的中文字体。按[工作区与验收记录](workspace.md)区分自动检查、人工核验和逐页审阅。
</details>

## 参与维护

新增比赛时在[目录](competition-sources.json)中提供原名、常用别名、地区、类型、检索语言及主办方的直接链接。不要写死当前截止日或默认资格。提交前运行离线测试。请勿提交个人材料、未公开作品、源文件索引、下载的往届作品或评审记录。打包内容不含测试目录。

```bash
python -m unittest discover -s tests -v
python scripts/pack_skill.py . --out dist/write-competition-application.skill
```

[全球赛制指南](global-playbook.md) · [MIT License](../LICENSE)
