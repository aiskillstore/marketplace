# 往届作品怎样影响本稿

目标是找到评委可以检查的论证方式和适用的图文结构。先核实比赛允许的协助、当届规则与参赛语言，再看可比样本。每次任务使用本地文件分析，不向模型训练服务上传稿件，不修改模型权重。只想改一句话或只要原件时，按用户范围直接完成。

已有或需要建立[本地案例库](case-library.md)时，先匹配本地原件，再用公开记录补查缺口。

## 从作品到方案

1. 按[下载流程](auto-production.md)寻找公开全文和当届模板。优先同一比赛、同赛道、同组别、近年、相近项目。向用户要原件之前，先查主办方、合作展示平台、获奖名单及公开的作者单位。地方奖、全国奖、国际赛和展览入围分别记录。限定中国国奖时，核实主办方所在国家、主办方正式名单和组别，并且只绑定符合要求的作品。
2. 先运行 `--materials-only`。在 `index.html` 和 `manifest.json` 找到每份 `winner` 文件。Agent 打开原文，将标题、队号或作者与主办方名单交叉核实。确认是否全文、校订稿、摘要或展示稿。只读到名单时不推断写法。PDF 和 DOCX 才能参与自动版式学习。扫描稿先按[识图流程](visual-research.md)核对原页。未核实的文件可预览，不能给正式方案投票。
3. Agent 用原件记录中的完整 SHA-256 建立 `learning.verified_samples`。每份一条，详细字段见[可运行样例](../examples/study-awards.json)。每个样本写清 `kind`。完整 PDF 或 DOCX 用 `fulltext`，演示用 `deck`，技术节选用 `excerpt`，讲稿用 `speech`。缺少类型的 PDF 进入待分类，不能用于正文分析。旧版 DOCX 兼容原设置。`verified` 只在完成上一步后填写。标记是 Agent 做出的核对记录，脚本只检查记录和原件能否对应，无法单独认证奖项。身份不明就保留缺口。同名比赛、分校选拔和国家赛不可混用。
4. 用 `--reuse` 重读已下载原件。先查看 `strategy.md`，有疑问按 `strategy.json` 中的文件 ID、页码和段落号回查。读一段关键论证、查一次图文呼应、看一个结论的限制条件。分别标明实际观察、对本稿的改写建议及不可迁移部分。对新项目重用之前的原件时重新审查用途、比赛类别和规则。
5. 根据项目事实写新稿，用实际证据支持每一个结论。只借用结构、图种和表达顺序。检查是否出现与参考稿相同的独特措辞、队名、图像或数值。成稿与内部分析分开。涉及严格提交模板时，只通过[模板副本](docx-workflow.md)填报，经核实的本年度要求优先。

```bash
python scripts/prepare_submission.py ../job.json --materials-only --out ../originals
python scripts/prepare_submission.py ../job.json --reuse ../originals/manifest.json --out ../reviewed
```

不把编辑 JSON 或逐张选图的工作转给用户。若材料不允许自动下载，但可以正常阅读，按实际阅读范围记录章节、图号、文章与奖项来源。手工阅读笔记不计入已解析全文的数量。内置[中国数模案例](national-modeling.json)仅在全国大学生数学建模竞赛本科组主题相符时参考。其公开展示资料来自 2017 年，名单由[全国组委会公布](https://www.mcm.edu.cn/html_cn/node/bcf1ba1418779fab1ee5f10717b95bfc.html)，不能代替当届规则。

## 根据赛制和内容选择

`learning.family` 可为 `auto`、`modeling`、`engineering`、`science`、`venture`、`public`、`design`、`writing` 或 `general`。自动选择考虑赛事名、`learning.criteria` 中的官方评分项关键词以及正文。选项是写作方法，没有赛事排名或预测分数。多人现场、算法测试、纯艺术等任务先按[全球赛制指南](global-playbook.md)确定是否真的需要书面稿。不能把全部任务变成申报书。

| 场景 | 先核实什么 | 配图取舍 |
|---|---|---|
| 数模、科学 | 指标、基线、输入、估计误差和边界 | 量化图采用真实数轴，不能用立体透视改变比例 |
| 工程设计 | 失效条件、结构变化、同条件验证 | 已知部件可用立体分解，照片和测试原件另列 |
| 创业、公益 | 实际客户或受益人、成本、交付和持续性 | 区分场景说明、现场记录和真实订单 |
| 设计、写作 | 创作意图、迭代过程、评价标准和原创规则 | 优先原创作品图。文字赛事默认不开启自动图库配图 |

- `event` 使用规范赛事名，届次单列。`learning.track` 记录组别。`learning.same_event_only: true` 可排除同领域其他比赛。`learning.levels` 可选 `national`、`international`、`regional`、`other`。`national` 表示该国全国层级，不能直接翻译为中国国奖。指定只研究某一比赛的全国奖时，同时限定赛事和级别。
- 每条核实记录包括 `sha256`、`verified`、`year`、`event`、`family`、`level`、`award`、`proof_url`、`locator`、`checked_on`。可加 `track` 和 `topics`。先按赛制、级别与组别过滤，再优先同赛事、同组别、主题相合的作品，最多选择 5 份。重复文字只计一次。`learning.require_verified: true` 会把缺少合格全文的任务标为不完整。
- 中、英、日文常见标题和论证信号按规则识别。PDF 最多采样 40 页，长稿保留开头、结尾和分散的中间页。表格主要按表题统计，字号、页边距、图像面积和留白是估算。DOCX 无可靠页码时只报段落，不估算页数。稿件识别不全时补充看页记录，不能把关键词命中当作已经证明的论证关系。
- 图题不能确定图种时看原页。核实记录可附 `visual_checks`，例如 `[{"locator":"p.4","type":"map"}]`。同一页多个已识别图题时加 `index`，按出现顺序从 1 计。支持 `map`、`flow`、`plot`、`chart`、`diagram`、`photo`。图种偏好仅在段落匹配程度相同时参与排序。不同题材不能强行复用同一类图。
- 先找过半作品出现的章节，再看哪一节通常在前。遇到分歧保留差异。方法、对照、证据、解释和限制的相邻线索用于定位，核对原文后才可改写。只是一次获奖的写法不能解释获奖原因。

## 控制成稿

将[内容块](docx-workflow.md)按真实作用填写 `purpose`。可选值为 `summary`、`context`、`problem`、`gap`、`method`、`design`、`results`、`validation`、`discussion`、`impact`、`feasibility`、`limits`、`conclusion`、`references` 和 `appendix`。全新自由排版稿设 `learning.new_draft: true`，从一级标题开始，每节以 `heading1` 或 `chapter_header` 加 `purpose` 标注。程序把整节和所附图表一起移动。已有编号、固定块、分页、交叉引用或目标顺序无法容纳的章节会阻止自动换序。对原稿和引用关系复杂的稿件，只读取建议并人工逐处核对。

`learning.rules` 可设置 `locked_layout`、`section_order`、`allow_images`、`allow_depth`、`max_figures`、`min_ppi`、`body_pt`、`margins_cm`、`max_pages`。这些值来自当届规则。正文字号只控制段落，图片像素门槛只控制自动选图。已有手动内容不默删，冲突会标记待处理。`template_fill` 自动锁定版式。手动确认表格、嵌入图和脚注。`learning: false` 关闭本轮学习。

立体图使用 `diagram` 内容块的 `spec.kind: "depth_layers"`，支持 2 至 5 层。`motif` 可用 `optics`、`chip`、`conveyor`、`assembly`、`modules`、`plain`。工程、设计类有依据的兼容 `isometric_layers` 会自动升级。只画用户材料支持的部件，未知形状用普通层，并在图注说明示意范围。数学关系、销量、评分和财务比较保持二维。用 `layout.depth: false` 可关闭自动升级，已有显式立体图须另行核查。

## 三个可复现样例

```bash
python scripts/prepare_submission.py examples/engineering-job.json --offline --out ../engineering
python scripts/prepare_submission.py examples/modeling-job.json --offline --out ../modeling
python scripts/prepare_submission.py examples/study-awards.json --materials-only --out ../study
```

前两个是自编练习。第三个下载日本统计中心的 [2024 年](https://www.nstac.go.jp/statcompe/past/award-2024/) 和 [2025 年](https://www.nstac.go.jp/statcompe/past/award-2025/) 大学生及一般组公开获奖原稿，核对的是日本总务大臣奖。主办方更新原件后，旧摘要会失配。此时重新阅读和复核，不直接改摘要以跳过检查。
