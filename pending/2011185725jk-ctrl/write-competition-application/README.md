<a href="https://2011185725jk-ctrl.github.io/write-competition-application/">
  <picture>
    <source media="(max-width: 560px)" srcset="assets/masthead-mobile.svg">
    <img width="100%" src="assets/masthead.svg" alt="竞赛助手 · 获奖作品检索与参赛材料编排">
  </picture>
</a>

<p align="center">
  <strong><a href="https://2011185725jk-ctrl.github.io/write-competition-application/">在线检索</a></strong> &ensp; <a href="#安装">安装</a> &ensp; <a href="https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest">下载</a> &ensp; <a href="#使用文档">文档</a> &ensp; <a href="README.en.md">English</a>
</p>

**竞赛助手**把获奖作品、原始材料和获奖依据放在一起。网页版可免费检索 **85 个项目的 96 条公开资料**，无需注册。安装 Skill 后，Codex 或 Antigravity 还能下载公开原件，按比赛模板为 Word 项目书配图排版。

[挑战杯答辩 PPT](https://2011185725jk-ctrl.github.io/write-competition-application/challenge-cup/)　[国创赛金奖项目](https://2011185725jk-ctrl.github.io/write-competition-application/innovation/)　[数模获奖论文](https://2011185725jk-ctrl.github.io/write-competition-application/modeling/)　[CFA 冠军报告](https://2011185725jk-ctrl.github.io/write-competition-application/cfa/)

```bash
npx skills add 2011185725jk-ctrl/write-competition-application
```

[安装 Python 依赖](#安装) · [下载可编辑 Word 教学样张](https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest/download/engineering-example.docx) · [引用与分享](#引用与分享)

## 案例选读

| 获奖项目 | 公开材料与阅读重点 |
| :--- | :--- |
| [推理加速](https://2011185725jk-ctrl.github.io/write-competition-application/#defense)<br>挑战杯 | **北京邮电大学 · 专项一等奖**<br>对照决赛 PPT 与技术文档里的架构图，再看团队如何比较推理速度和精度。 |
| [夏小满](https://2011185725jk-ctrl.github.io/write-competition-application/#museum)<br>互联网+ | **宁波工程学院 · 全国金奖**<br>路演稿节选讲述了敦煌文创合作，以及设计费、销售分成和版税三种收入来源。 |
| [慧眼识瑕](https://2011185725jk-ctrl.github.io/write-competition-application/#pcb)<br>挑战杯 | **华中科技大学 · 专项特等奖**<br>对照答辩稿开头的四个电路板质检难点，逐项查看团队给出的解决方案。 |
| [Lightspeed](https://2011185725jk-ctrl.github.io/write-competition-application/#finance)<br>CFA | **滑铁卢大学 · 全球冠军**<br>从答辩演示回到研究报告第 2 页，核对团队如何用业务指标支持估值假设。 |

<details>
<summary><strong>阅读示例</strong>　北邮的技术文档与答辩 PPT</summary>

在检索页输入 `北邮` 或作品编号 `515501`，可以同时打开两份材料。

- **架构设计**　把 PPT 第 5 页和原合订本第 11 页并排打开。如果用的是本地节选，对应第 5 页。先找两边都保留的模块，再看哪些细节只在书面稿里解释。
- **性能验证**　看 PPT 第 16–19 页。先确认各表的基线，再比较推理速度和精度，避免把不同测试条件下的数字放在一起。

[团队公开仓库](https://github.com/dinosaur666/Challenge-Cup-2025) · [华为赛题终审名单](https://developer.huaweicloud.com/tags/200035/post_2) · [本地复现](examples/defense-match.json)

</details>

## 安装

**交给助手安装**　把下面两行发给能运行命令的助手，先用自带的教学数据生成一份文档。

```text
请安装竞赛助手和 Python 依赖，在技能目录运行 python scripts/quickstart.py，打开生成的示例。
https://github.com/2011185725jk-ctrl/write-competition-application
```

**自己安装**　用 [Skills CLI](https://github.com/vercel-labs/skills) 执行页面上方的 `npx` 命令，或[下载技能包](https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest/download/write-competition-application.skill)后[手动安装](references/commands.md)。在技能目录用 Python 3.10 或更高版本运行下列命令。

```bash
python -m pip install -r requirements.txt
python scripts/quickstart.py
```

打开终端显示的 `index.html`，可以查看结构图、输入数据和可编辑 Word。示例使用虚构数据，无需联网建库或安装 Office。要检索更多作品，再让助手[建立本地案例库](references/case-library.md)。

只需离线查作品，可以[下载单文件网页](https://github.com/2011185725jk-ctrl/write-competition-application/releases/latest/download/competition-search.html)。打开原始来源需要联网。

## 使用示例

**查找同类作品**　可以先给出比赛、题目和最关心的问题。

> 我要参加挑战杯，项目是电路板缺陷检测。请下载同类国奖作品，标出团队如何证明漏检率下降，并列出原文页码或段落。只有报道的项目单独列出。

**整理参赛材料**　把比赛通知、初稿、照片和实验记录放在同一目录下。

> 按今年的申报书模板整理初稿。用我的样机照片说明结构，把测试条件和对照结果排在同一页。缺少的证据请标注，最后交付可编辑的 Word。

<details>
<summary>查看排版样张 · 工程结构图与同条件对照表</summary>

<p align="center"><img src="examples/engineering-preview.png" width="610" alt="教学示例中的读码工位分解图、图注与测试表"></p>

样张使用教学数据。导出 PDF 需要 LibreOffice 或 Windows 版 Word。[复现示例](references/commands.md)

</details>

## 资料范围

网页收录 **21 份完整作品、11 份演示、1 份讲稿、1 份技术文档节选和 62 条项目介绍**。完整作品涵盖数模、统计、科研写作和商业研究。演示材料包括北邮团队的 PPTX 及 10 份 CFA 全球冠军演示 PDF。

本地建库另可提取挑战杯和国创赛的 **9,183 条名单记录**，用于按学校和题名查找原件。名单记录与项目介绍不计入全文。两项赛事的完整获奖申报书和商业计划书仍待核实收录。

原件保存在本地。下载、引用和参赛时请遵守发布方许可及当届比赛的 AI 使用规定。欢迎[推荐公开作品](https://github.com/2011185725jk-ctrl/write-competition-application/issues/new?template=share-case.yml)，请只提交公开来源，勿上传报名表或私有项目文件。

## 引用与分享

在课程、研究或项目中使用了竞赛助手，可以通过 GitHub 的 **Cite this repository** 复制软件引用，或下载 [BibTeX](citation.bib) 和 [CITATION.cff](CITATION.cff)。引用往届作品时，请在检索结果的“来源与阅读说明”中复制对应原始出处，并按发布方要求标注作者。

要发给队友，点结果旁的“复制项目链接”，对方打开就能看到同一项目的材料。链接只含公开记录编号。也可以[下载带二维码的分享海报](https://2011185725jk-ctrl.github.io/write-competition-application/poster.png)。如果这个工具帮到了你，欢迎在 GitHub 点 Star 收藏或[分享使用反馈](https://github.com/2011185725jk-ctrl/write-competition-application/issues/new?template=feedback.yml)。

## 使用文档

[安装与命令](references/commands.md) · [案例库与来源](references/case-library.md) · [获奖稿分析](references/award-learning.md) · [配图与排版](references/auto-production.md) · [全球赛事](references/global-playbook.md) · [版本记录](CHANGELOG.md) · [MIT](LICENSE)
