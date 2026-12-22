<div align="center">

# Yuzhang Style for Notion

An Agent Skill for Claude Code, Codex, and other assistants. Turn papers, figures, and rough drafts into research notes people can follow and check against the source.

[See a real example](#example) · [Install and try](#quickstart) · [Skill instructions](SKILL.md) · [简体中文](README.md) / **English**

</div>

[Where should a paper’s figure go in a Notion research note?](https://yuzhang-zhong.github.io/yuzhang-style-notion/)

[What belongs beside a benchmark number?](https://yuzhang-zhong.github.io/yuzhang-style-notion/#denominator) Keep the metric, denominator, evaluation split, baseline and paper version together. For example, 18 correct out of 20 is 90%. A second 90% on another test set answers a different question. Check both sources before comparing.

<a name="example"></a>

## What a note looks like

The [Coding Harness note](examples/coding-harness/README.md) uses the author’s original diagram to explain when to fix a single task and when to change the process across tasks.

The [Auto-Research Harness example in Chinese](examples/auto-research/README.md) includes a genuine screenshot of the public edition of my original notes.

In my [Computer-Use Agent Harness](https://yuzhang-zhong.github.io/blog/agent-harness-computer-use/) notes, I started with a practical question about OSWorld: **If an agent says it's done, how does the benchmark know it actually changed the file?** That gives you a reason to look at Figure 2 and an idea of which part to follow.

![OSWorld Figure 2: task configuration on the left, coordinator in the center, and virtual machine and evaluation on the right](examples/osworld-note/osworld-fig2.png)

*Xie et al., 2024, [OSWorld v2, Figure 2](https://arxiv.org/html/2404.07972v2#S2.F2), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped from the paper page; figure content unchanged. Look for the evaluator on the right: it checks the state after the task, rather than asking the agent whether it succeeded.*

The paragraph after the image gives the limit: this is how **OSWorld** checks outcomes; it doesn't give us one scoring rule for every desktop task. [Read the worked note and try it yourself →](examples/osworld-note/README.en.md) · [More examples (Chinese): a full SWE-agent walkthrough, a before-and-after rewrite, and in-place deepening](examples/README.md)

## What the skill does

- **Find the reader's question.** Walk through a mechanism in a paper note; organize a survey by approaches or unresolved disagreements rather than by paper title.
- **Put each figure where it earns its place.** Set up the question, show the figure, and tell the reader which panel or condition to look at. Link out or use a labeled schematic if reuse rights are unclear.
- **Keep claims close to their evidence.** Record the version, comparison, budget, and denominator that matter. Separate what the paper measured from your interpretation and what hasn't been tested.
- **Keep the author's structure when editing.** Deepen the existing outline. Translate paragraph by paragraph and keep figures, captions, and links in place.

The layout borrows from the [spatial contiguity principle in multimedia learning](https://doi.org/10.1207/S15326985EP3801_6): put related text and pictures near each other. This motivates a design choice; it doesn't measure the skill's effect on reading speed or comprehension.

<a name="quickstart"></a>

## Install and try it

Choose your client with the [Skills CLI](https://github.com/vercel-labs/skills):

```bash
npx skills add yuzhang-zhong/yuzhang-style-notion --skill yuzhang-style-notion
```

Or clone into the personal Claude Code skills folder (update an existing copy rather than cloning over it):

```bash
git clone https://github.com/yuzhang-zhong/yuzhang-style-notion.git ~/.claude/skills/yuzhang-style-notion
```

Try this from a checkout:

```text
Use yuzhang-style-notion with examples/osworld-note/input.en.md and the linked paper.
Write one section for a reader new to OSWorld: how do we know a task finished?
Use the bundled Figure 2 and point to the relevant part in the caption.
Return Markdown only; do not edit Notion.
```

Expect one Markdown section you can read on its own: a question, an attributed figure, and a sentence explaining what the evidence does not establish. Without a skills installer, give your assistant [SKILL.md](SKILL.md) and the inputs directly. **You don't need a Notion account to try it.** Writing into Notion requires a connected account with permission to edit the target.

<details>
<summary>Templates, references, and reproducibility</summary>

- [Single-question note](templates/research-note.md) · [Topic survey](templates/topic-survey.md)
- [Page patterns](references/page-patterns.md) · [Visual execution](references/visual-execution.md) · [Number scope](references/number-scope.md)
- [Survey research](references/survey-research.md) · [Notion execution](references/notion-execution.md)
- [Runbook and acceptance checks](references/runbook.md) · [Evidence review](references/evidence-pass.md) · [Short fictional example](examples/figure-led-section.md) · [Crop a paper figure by its caption](scripts/crop_figure.py)


<img src="assets/research-note-cover.webp" width="720" alt="Editorial illustration of loose reading material becoming a note with a figure and its caption" />

</details>

[MIT](LICENSE) · [Cite](CITATION.cff) · The cover is a generated editorial illustration, not a Notion screenshot or experimental result. Included paper figures retain their stated licenses.
