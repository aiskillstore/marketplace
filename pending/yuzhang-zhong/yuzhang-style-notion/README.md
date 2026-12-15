# Yuzhang Style for Notion

**把一篇论文或一组材料，整理成一页好读、能查证的 Notion 研究笔记。** 每节讲一个问题，图和解释放在一起，关键结论能找到出处。

[看完整章节截图](#example) · [安装与试用](#quickstart) · [SKILL.md](SKILL.md) · [English](README.en.md)

[把论文整理成 Notion 笔记，原图应该放在哪一段？](https://yuzhang-zhong.github.io/yuzhang-style-notion/zh/)

[综述里的实验数字怎样保留口径？](https://yuzhang-zhong.github.io/yuzhang-style-notion/zh/#denominator) 将指标、分母、测试划分、基线和论文版本放在一起。例如 20 题答对 18 题是 90%，另一测试集的 90% 对应不同问题。先核对两份原始材料。

<a name="example"></a>

## 先看这两节

两张截图都是公开原文的完整小节。**想看实际怎么改流程，读 Coding；想先建立全局框架，读 Auto-Research。** 图内的小字可用「单看框架图」放大。

- [Coding Harness：怎么把一次失败变成流程改进？](#coding-chapter)
- [Auto-Research：六个科研阶段是怎么分的？](#research-chapter)

<a name="coding-chapter"></a>

### 01 · Coding Harness：一次失败，怎么改到流程上？

从闭环图上排第 **2 → 3 → 4** 步看起：找出失败原因、只改一处、再跑回归。图下有四个小节，分别讲**归因、维护 Memory 与 Skill、保存和回滚、回归评估**。

[读原文](https://yuzhang-zhong.github.io/blog/agent-harness-coding/zh/#harness-外环根据任务结果持续改进-harness) · [单看框架图](examples/coding-harness/coding-harness-loop.png) · [完整截图](examples/coding-harness/outer-loop-chapter.webp) · [手机长图](examples/coding-harness/outer-loop-chapter-mobile.webp)

<a href="examples/coding-harness/outer-loop-chapter.webp">
  <picture>
    <source media="(max-width: 600px)" srcset="examples/coding-harness/outer-loop-chapter-mobile.webp">
    <img src="examples/coding-harness/outer-loop-chapter.webp" width="736" alt="Coding 外环完整截图。闭环图之后依次是失败归因、维护 Memory 和 Skill、修改与回滚、回归评估。">
  </picture>
</a>

*闭环图为作者自绘，概念参考 [Lin et al., AHE v1](https://arxiv.org/abs/2604.25850v1)。*

<a name="research-chapter"></a>

### 02 · Auto-Research：先看这张科研流程地图

**先横着读六列**，从文献调研看到论文生成。**再竖着看其中一列**，例如「实验执行」，区分这个阶段需要的模型能力、系统方法、科研任务与应用。图注保留了论文出处。

[读原文](https://yuzhang-zhong.github.io/blog/agent-harness-auto-research/zh/#1-auto-research的基本框架) · [单看框架图](https://yuzhang-zhong.github.io/images/blog/01-survey-overview.png) · [完整截图](examples/auto-research/framework-chapter.webp) · [手机长图](examples/auto-research/framework-chapter-mobile.webp)

<a href="examples/auto-research/framework-chapter.webp">
  <picture>
    <source media="(max-width: 600px)" srcset="examples/auto-research/framework-chapter-mobile.webp">
    <img src="examples/auto-research/framework-chapter.webp" width="736" alt="Auto-Research 基本框架完整截图。先列出六个科研阶段，再放四层六列的原论文框架图和出处。">
  </picture>
</a>

*图源：[Tie et al., A Survey of AI Scientists，图 1](https://arxiv.org/abs/2510.23045)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。[继续读实验树示例](examples/auto-research/README.md)。*

普通笔记常把图补在段尾；这里把图留在刚讲到那个问题的位置。想看同一段内容怎么排，可以展开下面的对照。

<details>
<summary>同一份材料：普通笔记和图文排版有什么区别？</summary>

拿 Coding Harness 的一个例子来看：Agent 修好了这次的报错，下次为什么还要人提醒它跑哪组测试？两版用同一段内容和同一张外环图的局部。

<p>
  <a href="examples/coding-harness/layout-plain.webp"><img src="examples/coding-harness/layout-plain.webp" width="380" alt="普通笔记：标题写主题，例子、结论和验证办法集中写完，最后放外环图和图注。" /></a>
  <a href="examples/coding-harness/layout-figure-led.webp"><img src="examples/coding-harness/layout-figure-led.webp" width="380" alt="图文笔记：标题先问下次会不会还错，橙色标出改的是找测试的流程，紧接外环第 2–4 步、图注和解释。" /></a>
</p>

普通笔记把正文讲完再贴图。图文版在讲到「外环到底改什么」时就把图放进来，图注直接指到 **定位原因 → 改一处 → 跑回归**，然后回到上面的例子。只扫标题、重点句和图注，也知道这一节在讲什么。

*上方是排版示意，不是两次模型运行的结果。[看完整 Coding 示例及图源 →](examples/coding-harness/README.md)*

</details>

## 这个 skill 会整理什么

1. **先写清读者想弄明白什么。** 一篇精读可以沿一个机制讲；读几篇论文时，按它们在解决的问题或各自的局限组织，不轮流念摘要。
2. **等读者需要图的时候再放图。** 上一段把问题立住，图注指向要看的箭头、面板或对照条件，下一段继续解释。图文相邻参考了[多媒体学习中的空间邻近原则](https://doi.org/10.1207/S15326985EP3801_6)；这是排版依据，不是这个 skill 的效果评测。
3. **结论写到证据够得着的地方。** 数字旁保留原文版本、分母和实验条件；论文所报、我自己的判断、还没跑的实验，分别写清楚。

如果已经有原稿，优先保留它的结构和语气。**加深是在原脉络里补证据；翻译是逐段对应**，图、图注和链接不挪位。

<a name="quickstart"></a>

## 安装与试用

用 [Skills CLI](https://github.com/vercel-labs/skills) 选 Claude Code、Codex 等客户端：

```bash
npx skills add yuzhang-zhong/yuzhang-style-notion --skill yuzhang-style-notion
```

可以先拿 [Coding 示例材料](examples/coding-harness/input.md) 试。打开材料页，或在仓库目录把它和这条提示交给助手：

```text
用 yuzhang-style-notion，把 Coding Harness 的示例材料写成一节中文笔记。
从「修好一个任务，怎么知道流程真的变好了？」讲起。
把外环图放在对应段落下面，告诉我先看哪三步，以及这张图不能证明什么。
先给 Markdown，不写入 Notion。
```

不用连 Notion 就能试；没有安装器也可以把 [SKILL.md](SKILL.md) 和材料直接交给助手。要写回 Notion，才需要连接和目标页权限。

<details>
<summary>已有笔记？这里有两条可复制的提示</summary>

**加深原稿**

```text
保留我的小节顺序、语气和已有图片。在最需要补证据的那一节，加一篇确实回答了这个问题的论文。
补完检查前面的导读、图注和参考文献是否还对得上。不要另开一页。
```

**逐段翻译**

```text
逐段翻译成英文，不做摘要。标题、图与段落的关系、图注、链接和数字都保留。
遇到原文含义不确定的地方先标出，不自行补结论。
```

</details>

## 模板与手册

- **从空白开始：** [单篇笔记](templates/research-note.md) · [主题综述](templates/topic-survey.md)
- **写完自己核一遍：** [证据复核](references/evidence-pass.md) · [配图与署名](references/visual-execution.md) · [验收清单](references/runbook.md)
- **写进 Notion：** [原生块、图片和写入后检查](references/notion-execution.md)

<details>
<summary>更多参考</summary>

[页面结构](references/page-patterns.md) · [数字口径](references/number-scope.md) · [综述检索](references/survey-research.md) · [OSWorld 短例子](examples/osworld-note/README.md) · [更多示例](examples/README.md) · [按图注裁论文图](scripts/crop_figure.py)

<img src="assets/research-note-cover.webp" width="620" alt="编辑插画：把散落的阅读材料整理成一张有图和图注的研究笔记" />

*这张是 AI 生成的插画。上面的原文截图来自公开笔记。*

</details>

[MIT](LICENSE) · [引用](CITATION.cff)。论文配图按各自标明的许可使用。
