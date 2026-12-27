# 本地获奖案例库

[回首页](../README.md) · [样例任务](../examples/case-match.json) · [核验过的来源清单](case-sources.json) · [分析方法](award-learning.md)

把比赛通知和项目书交给助手即可。以下命令供 Agent 和维护者使用。Python 3.10+，先按[安装说明](commands.md)安装依赖。案例库和任务输出放在技能目录之外。阅读下载作品时遵守来源方条件，未获许可不转发原件。

## 在线检索

[网页版](https://2011185725jk-ctrl.github.io/write-competition-application/)按赛事、年份、学校和标题合并同一项目的不同材料。用空格隔开关键词，例如 `挑战杯 大模型`。赛事、年份和材料类型同时生效。展开“来源与阅读说明”可查看原发布页与奖项定位。网页只含公开索引，查完整名单和生成阅读笔记请使用本地库。

<details>
<summary>网页版界面预览</summary>

<picture>
  <source media="(max-width: 560px)" srcset="../assets/search-mobile.png">
  <img src="../assets/search-preview.png" width="100%" alt="网页按赛事、年份和材料类型筛选，北邮获奖作品的答辩与技术文档合并展示">
</picture>

</details>

## 第一次运行

```bash
python scripts/case_library.py sync --library ../case-library
python scripts/case_library.py match --library ../case-library --job examples/case-match-cn.json
python scripts/prepare_submission.py examples/case-match.json --materials-only --offline --out ../heat-study
```

第一条需要网络。第二条只在本机查国创赛高教主赛道，明确要求中国国家级。第三条阅读可比的获奖全文，打开 `../heat-study/case-matches.html` 和 `strategy.md`。每次用新输出目录。资料库可以反复使用，双击 `../case-library/index.html` 就能查题目、学校、届次和奖项，名单链接可打开本地 PDF 原页。`--language en` 生成英文目录，也可以在页面切换语言。

| 实测来源 | 文件或记录 | 能做什么 |
| --- | ---: | --- |
| 第十二、十七、十八届挑战杯课外学术科技作品竞赛 | 1,114 + 1,233 + 1,671 | 按标题、学校和名单页码追查原件 |
| 第十四届挑战杯创业计划竞赛主体赛 | 1,797 | 区分创业计划与学术作品 |
| 中国国际大学生创新大赛 2025 高教主赛道、青年红色筑梦之旅 | 2,706 + 662 | 分赛道查名单 |
| 两大赛事的官方展示与高校报道 | 61 条，其中 15 条核对过指定段落 | 找项目和选题线索，核对公开介绍 |
| IM²C 获奖记录 | 1 条 | 原件未通过文件检查，不参与全文分析 |
| 数模与统计、灾害研究、科学写作、商业研究 | 6 + 2 + 3 + 10 份全文 | 在题目和写作类型相近时比较写法与图表 |
| 挑战杯揭榜挂帅 | 1 份 PPTX，1 份技术文档节选，1 份讲稿 | 对照答辩和技术正文，查看报告实际讲到哪里 |
| CFA Institute Research Challenge | 10 份演示 PDF | 对读同届冠军的分析报告和演示材料 |

共 9,183 条名单线索，62 条展示与报道，21 份全文，11 份演示材料，1 份讲稿，1 份技术文档节选。这里统计材料记录，同一项目可能对应多种材料，匹配时合并同届、同题、同校的重复线索。名单页引用 PDF 文件页。第十二届三等奖末项题名被截断，未导入。第十四届主体赛铜奖表头和可解析行数相差一条。早期 PDF 文字层有错字，核验奖项时须打开原页。旧站维护可能只剩名单可访问。收录不代表覆盖全部届次和赛道。

挑战杯和国创赛暂未核实到可收录的完整获奖申报书或商业计划书。21 份全文包括[广西民族大学标注为全国一等奖的匿名数模论文](https://col.gxmzu.edu.cn/mathmod/Explorer.aspx?Type=Data&ID=071be358-3065-416c-bb8f-aaf9a82afb5b)，未独立核对组委会队号。另有[日本统计中心](https://www.nstac.go.jp/statcompe/past/award-2025/)、[美国 M3](https://m3challenge.siam.org/resources/archives/2025-year-at-a-glance/2025-winning-solutions/)、[科罗拉多大学](https://hazards.colorado.edu/center-news/introducing-the-2026-student-paper-competition-winners)、[剑桥大学学院](https://www.murrayedwards.cam.ac.uk/college-news/winners-science-essay-competition-announced)和 [CFA Institute](https://www.cfainstitute.org/insights/events/research-challenge/past-champions)公开的作品。科罗拉多大学两篇为校订版，不能断言原始投稿采用相同版式。严格要求主办方核实的任务，设 `learning.require_official: true`，只有标注 `proof_type: "organizer"` 的记录可参与分析。

## 按项目匹配

将下列对象放在任务 JSON 的 `case_library` 字段，路径相对于任务文件。示例项目存放在 `examples/`，所以多用一级 `../`。

```json
{
  "path": "../case-library",
  "top_k": 3,
  "update_after_days": 7,
  "auto_ingest": true
}
```

- 省略配置时会查任务文件旁已存在的 `case-library/cases.sqlite3`。`case_library: false` 关闭本次匹配。`learning: false` 关闭整个学习流程。未配置更新天数时只读本地库。
- 用项目标题、关键词、正文与原件抽取的词项进行本地匹配。中文拆成相邻字，英文按词匹配，可经 `layout.aliases` 加入多语别名。标题、稀有术语、相同赛道和相同写作类型优先。同赛优先于跨赛。只有与任务写作类型一致、核对记录有效且能分析的全文可入选。`top_k` 为 1 到 5。排序分只用于找材料，不能预测评审结果。
- 用 `event` 区分“大挑”“小挑”“国创赛”。只填“挑战杯”会搜索两类。限定同赛国奖时用 `case_library.event_only: true`、`case_library.countries: ["CN"]` 和 `learning.levels: ["national"]`。可选 `case_library.years: ["2025"]`、`learning.track` 或 `learning.family`。国家按赛事来源记录，国际奖项需另看 `level`。指定赛道要人工复核缺少组别的记录。
- `case-matches.json` 提供命中词、奖项依据、位置和下一轮公开检索词。`fulltext` 列出可比较的完整书面作品，`supplements` 单独列出答辩演示、讲稿、技术节选和对应的阅读笔记，`leads` 列出报道、名单、相关研究、不同写作类型等线索。实际用于分析的作品见 `strategy.json` 的 `selected`。要求必须有全文时用 `learning.require_verified: true`，无可用原件返回不完整状态。
- 例如查爬壁机器人，先读[北科大介绍](https://me.ustb.edu.cn/xwdt/877e52b983404126a6732c95cf2d9bb5.htm)，用项目全称和学校回查正式名单与公开下载。检索热岛可查[杭州师范大学介绍](https://www.hznu.edu.cn/c/2023-10-31/2891267.shtml)和同领域其他比赛的建模报告。不能将跨赛方法说成目标比赛的获奖惯例。

## 答辩材料怎么读

```bash
python scripts/prepare_submission.py examples/defense-match.json --materials-only --offline --out ../defense-study
```

先按上面的命令建库。打开 `../defense-study/case-matches.html`。本例限定挑战杯、中国国家级、揭榜挂帅和发榜方核实。预期有两份材料，均出自[北京邮电大学 BUPT-ParCIS 团队](https://github.com/dinosaur666/Challenge-Cup-2025#license)，对应[华为赛题终审名单](https://developer.huaweicloud.com/tags/200035/post_2)的 515501。应显示 0 份可比较的完整书面稿。

- 对照答辩第 5 页与合订本第 11 页（本地第 5 页）的架构图，观察上台时哪些信息被保留。第 8–10 页看调优过程，第 16–19 页看对照对象和精度。
- 合订本有报名信息。脚本只保留原第 7–42 页，去除批注、链接和表单控件。提取页仍须人工核对，禁止外传。
- 华科[慧眼识瑕](https://github.com/HUSTMiracle/BLBDGCD_huawei2024)有[校方获奖记录](https://news.hust.edu.cn/info/1002/54038.htm)，仅收团队 README 中讲稿相关行。限定必须有主办方记录时，校方记录只能作线索。
- 国创赛前身第七届「互联网+」的[《夏小满》路演稿](https://cxcyxy.gdjdxy.edu.cn/info/1042/1460.htm)有删节，按[正式结果](https://cy.ncss.cn/information/8a80808d7f29b633017f6338d1ab0007)附件 1 金奖序号 86、最佳创意奖 D11 核对。六段文字存在 `reports/`，省略处单独标出。

## 跟踪团队和高校

```bash
python scripts/case_library.py sync --library ../case-library --source examples/team-watch.json
```

[团队示例](../examples/team-watch.json)按公开仓库的当前提交查文件。固定版本可指定 40 位 `commit`。`articles` 支持 `university`、`team` 和 `wechat`。下例使用占位地址，替换成公开的来源页。`include` 忽略大小写，要求至少命中一个词。省略时才用默认的答辩、计划书、报告等词。

```json
{
  "articles": [{
    "event": "中国国际大学生创新大赛",
    "family": "venture",
    "provider": "university",
    "page": "https://example.edu/competition/awards",
    "file_hosts": ["files.example.edu"],
    "include": ["计划书", "申报书", "路演"]
  }],
  "max_discovered": 5
}
```

仅跟踪指定网页和仓库。由助手查找新页面。附件限 PDF、DOCX 和 PPTX，经过筛选仍需打开内容核实。微信只处理能直接访问的 `mp.weixin.qq.com` 正文及普通公开附件。遇到验证、登录或仅视频时保留来源和缺口，换查学校或团队。`report_sections` 绑定逐段摘要，`report_sha256` 绑定合并结果。网页变化时会要求复核。各地访问条件不同，实测的 15 条本地摘录包括此前正常访问时缓存的 4 篇公众号专题。

明确类型后再写入 `cases`。`kind: "deck"` 可用 PPTX 或演示 PDF。`excerpt` 仅截取 PDF 指定页，`speech` 仅截取 UTF-8 文本指定行，均要求 `verified: true`、原始文件的 `sha256` 与 `span: [起, 止]`，从 1 开始且包含两端。只有完整正文使用 `kind: "fulltext"`，旧任务的 `verified_samples` 也应补齐。`study/` 存放逐页或逐段阅读笔记，图表和隐藏页需回原件复核。

## 持续补充新作品

```bash
python scripts/case_library.py sync --library ../case-library --refresh
python scripts/case_library.py sync --library ../case-library --source examples/case-watch.json
python scripts/case_library.py ingest --library ../case-library --run ../reviewed --job ../verified-job.json
python scripts/case_library.py index --library ../case-library
```

1. **检查旧来源**。默认同步复用校验通过的文件，`--refresh` 重新核对远端内容。`--pack china` 或 `--pack global` 只同步国内或境外来源，已有记录保留。`--offline` 只用指定本地文件和匹配缓存。`--reuse` 不联网。检查 `last-sync.json` 中的新增、变更、错误及摘录缺口。错误返回码为 2，成功条目保留，无法更新的旧版本仍按原核验日期显示。
2. **发现新来源**。按赛事原名与当地语言查主办方、组委会、院校项目库、团队或研究机构。找到新一届的页面加入私有来源文件。`--source` 使用该配置替代本轮内置清单，旧库保留。`organizers` 从明确的主办方页面识别公开附件并下载，默认进入 `unknown`。下面三个库按公开题名检索 PDF，均进入 `related`。仅发送公开查询词，绝不发送未公开的项目正文。每批默认最多 12 个发现项，可设 `max_discovered` 为 0 至 50。
3. **核验后再学**。打开全文与奖项原页，核对奖项、学校或队号、赛道和是否有缺页。论文发表版、路演、摘要和报名原稿分开记。按[核验说明](award-learning.md)在任务 `learning.verified_samples` 填入原件哈希及依据。`ingest` 从已完成任务读取 `files/winner`，不收生成稿。也可直接在私有来源文件里追加已核对的 `cases`，参照[现有记录](case-sources.json)，本地原件用 `path` 替换 `url`，文件应位于该配置所在目录内。禁止复制旧文件的核验标志给新文件。
4. **以后使用**。设置 `update_after_days` 后，下次在线使用时按间隔刷新来源，0 表示每次。`case_library.source` 可指向私有来源配置。`auto_ingest` 将本次新核验的完整原件加入本地库。保留同一 `key` 的版本历史，已核实全文不会被低等级线索覆盖。若主办方更换正文，先复核再更新摘要。更新在运行时执行，不会安装后台任务或训练模型。固定的历史清单无法预测新一届网址，需要 Agent 查找新页面。

示例来源配置如下。先使用公开题名短语，限定数量和主机，核对后再扩展。

```json
{
  "searches": [{
    "event": "Urban heat literature",
    "family": "science",
    "public_query": "urban heat",
    "providers": ["zenodo", "arxiv", "europepmc"],
    "limit": 2
  }],
  "max_discovered": 6
}
```

## 保存和核对

`cases.sqlite3` 保存索引、变更历史和来源状态。`originals/` 是核对和待核对的文件，`rosters/` 是名单，`reports/` 是校验到具体段落的公开报道摘录。下载仅支持符合检查要求的公开 HTTPS 地址。跨域附件须在相应条目列出 `file_hosts`。通常上限 25 MB。已绑定哈希且指定页码的 PDF 原始合订本允许读取至 32 MB，节选保存上限仍为 25 MB。登录、付费、禁止下载、文件主动内容或摘要不符时记录缺口，不能规避限制。

正文索引仅取 PDF 前 16 页或 DOCX 前 300 个段落的高频词，写作分析使用[另一套分散采样](award-learning.md)。只把索引作为阅读导航，最终引用回原件核对。手工配置来自可信操作者，不能把远程网页直接当成本地任务文件。

不要将库文件夹、运行结果、他人原件和未公开作品放入 Git 仓库或技能包。发布时仅附代码、公开来源、核验定位和教学示例。
