# 示例：一篇论文的精读页（SWE-agent）

> 对应模式：**新写（New）**。论文：Yang et al., *SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering*, NeurIPS 2024（[arXiv:2405.15793v3](https://arxiv.org/abs/2405.15793v3)，CC BY 4.0）。

<p align="center">
  <img src="assets/preview.png" width="720" alt="按 Notion 样式渲染的 SWE-agent 精读页：场景开头、橙色判断、论文图 1 和斜体图注" />
</p>

*页面在本地按 Notion 的排版渲染，不是 Notion 截图。完整内容见 [page.md](page.md)。*

## 输入

```text
用 yuzhang-style-notion 写一页 SWE-agent 的精读笔记。
论文图用原图截图，放在讲到它的段落后面；数字要能查回表里的哪一格。
```

## 输出里值得看的地方

| 技能的要求 | 在这页里的样子 |
| --- | --- |
| 从一个具体场景开始 | 一个 3,093 行的文件、shell 一次倒出几千行——这个文件后面每节都会回来 |
| 一句橙色判断 | 「没有换模型，换的是模型每一步看到什么」，决定了后文怎么读 |
| 原图紧跟段落，图注指路 | 图 3 的图注让读者看「3093 lines total」和 `edit 404:407`，许可证和页码写在图注里 |
| 数字带口径 | 一张表把摘要、引言、结果节里的四个说法对回表 1 的具体格子 |
| 指出论文内部不一致 | 「提升 64%」和「多 10.7 个百分点」比的不是同一个基线；HumanEvalFix 的 88.3% 对不上表 2 |
| 一句边界 | 消融只在 300 题、一个模型上做，3 个百分点是 9 道题 |
| 能动手的结尾 | 只改一处的对照、一个受益指标、一个代价指标、一个放弃条件，并写明「还没有跑」 |

## 文件

- [page.md](page.md)：完整页面，Notion 风格 Markdown（`<span color>`、`<toggle>` 是 Notion 的块，在 GitHub 上会显示成普通文字）。
- [assets/](assets/)：用 [`scripts/crop_figure.py`](../../scripts/crop_figure.py) 按图注从论文 PDF 裁出的四张图，每张都打开检查过。

```bash
python scripts/crop_figure.py 2405.15793.pdf "Figure 3" fig3-viewer-edit.png
python scripts/crop_figure.py 2405.15793.pdf "Table 1" table1-main-results.png --caption-above
```

写进 Notion 时，这些图先上传成文件块，再插到同样的位置；步骤见 [写进 Notion](../../references/notion-execution.md)。
