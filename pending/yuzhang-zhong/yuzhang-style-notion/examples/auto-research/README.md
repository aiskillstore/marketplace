# 一轮实验报错后，AI Scientist-v2 怎么接着做？

科研 agent 跑到一半报错，最容易想到的是再试一次。但「重跑整个实验」和「修一个已经定位的问题」是两件不同的事。读 AI Scientist-v2 时，我想知道的是：系统会把这次失败丢掉，还是拿它当下一步的起点？

在 [Yamada et al. 的论文 v1 §3.2.2](https://arxiv.org/html/2504.08066v1#S3.SS2.SSS2)，实验不是一张从头填到尾的清单，而是一棵可以继续长的树。每个节点对应一个实验尝试。正常跑通的节点有机会进一步改进；报错节点也可以继续探索，不过先处理它为什么跑不起来。

[![AI Scientist-v2 图 2：四阶段的实验搜索树；右侧图例区分 refinement 和 debugging](ai-scientist-v2-fig2.png)](ai-scientist-v2-fig2.png)

*Yamada et al., 2025，[AI Scientist-v2 v1，图 2](https://arxiv.org/html/2504.08066v1#S3.F2)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。直接裁自论文页，未改图内内容。先看右下角的两条分支，再沿虚线看较好的实验节点如何进入下一阶段。*

这张图把两个问题分开了：一个方案有没有跑通，以及跑通之后值不值得往下做。前者可以看程序和日志；后者还要回到研究问题、基线和评估协议。**图 2 讲的是搜索怎么组织，并没有单独证明树搜索就比线性重试更好。**

## 复跑这节

从[固定输入和原图](input.md)出发，按 [SKILL.md](../../SKILL.md) 写一节中文稿。先不写进 Notion，写完只看标题、图、图注，确认能回答「失败后怎么办」。读完正文，再确认图解、作者报告的内容和自己的推断没有混在一起。措辞不必相同。

这个例子改编自作者的 [Auto-Research Harness 中文笔记](https://yuzhang-zhong.github.io/blog/agent-harness-auto-research/zh/#a-%E6%A0%91%E6%90%9C%E7%B4%A2ai-scientist-v2)。[首页展示截图](public-notes-crop.jpg)取自该笔记的公开网页版，不是工作区截图，也不代表一次已记录的 skill 运行。
