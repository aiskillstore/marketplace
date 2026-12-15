# 示例

每个示例对应技能的一种模式，都有输入提示词、完整输出和「值得看的地方」。论文图来自 CC BY 4.0 的 arXiv 论文，用 [`scripts/crop_figure.py`](../scripts/crop_figure.py) 按图注裁出，图注写明出处、页码和许可证。预览图在本地按 Notion 排版渲染，不是 Notion 截图。

| 示例 | 模式 | 看什么 |
| --- | --- | --- |
| [Coding Harness：这次修好了，下次还会错吗](coding-harness/) | 新写 | 取自作者公开笔记：用「任务内环」和「Harness 外环」拆开两件事，作者自绘外环图，图注指到第 2 → 4 步；附固定输入 |
| [Auto-Research：一轮实验报错后怎么接着做](auto-research/) | 新写 | 取自作者公开笔记的一节：先提问题，再放 AI Scientist-v2 的树搜索图，图注指到右下角两条分支；附固定输入可复跑 |
| [OSWorld 怎么知道任务真的做完了](osworld-note/) | 新写 | 一篇论文、一张图：图注指到 evaluator，下一段写清这张图不能推出什么；有英文版 |
| [SWE-agent 论文精读](swe-agent-walkthrough/) | 新写 | 一个场景贯穿全文；四张原图各回答一个问题；摘要、引言、结果节里的四个数字对回表 1 的具体格子 |
| [改稿前后](before-after/) | 改稿 | 同一篇论文：「背景 / 方法 / 结果」式摘要和这个技能的写法逐条对照 |
| [在原页上加深](deepen-in-place/) | 加深 | 先列改动清单，再定点插入新小节，同步路标、口径表、结尾和参考文献 |
| [一段话引出一张图](figure-led-section.md) | 新写 | 不依赖论文：一个虚构场景配一张自制示意图，图注标明是示意 |

<p align="center">
  <a href="swe-agent-walkthrough/"><img src="swe-agent-walkthrough/assets/preview.png" width="250" alt="SWE-agent 精读页预览" /></a>
  <a href="before-after/"><img src="before-after/assets/before-after.png" width="400" alt="改稿前后对比" /></a>
  <a href="deepen-in-place/"><img src="deepen-in-place/assets/preview.png" width="250" alt="加深示例预览" /></a>
</p>

示例页里的数字都核对过论文 PDF（SWE-agent v3、SWE-bench v3）。标为「我的推算」的地方是对表里数字的算术，不是作者的说法。
