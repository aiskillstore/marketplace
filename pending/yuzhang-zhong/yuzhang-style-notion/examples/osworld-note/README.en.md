# How does OSWorld know the task was actually done?

A desktop agent says it renamed a spreadsheet tab. What would convince you? You could ask the model, or you could open the workbook and check the tab's name. The second option is the idea behind OSWorld's execution-based evaluation.

In [OSWorld v2 §2.1–2.2](https://arxiv.org/html/2404.07972v2#S2), a task specifies the starting state, an instruction, and an evaluator. The starting state puts the agent in the right environment for the task. After the run, the evaluator checks the relevant final state. Those are two different jobs; you can see them on separate sides of Figure 2.

![OSWorld workflow from task configuration through the coordinator to the simulator and evaluator](osworld-fig2.png)

*Xie et al., 2024, [OSWorld v2, Figure 2](https://arxiv.org/html/2404.07972v2#S2.F2), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped from the PDF page; figure content unchanged. Follow the task configuration on the left to the evaluator on the right.*

For the spreadsheet task, the workbook state is the evidence, not the agent's final message. This only works if someone has defined what counts as success for the task. A rule that checks tab names, for instance, doesn't tell you whether a chart is legible or whether a paragraph is well written. The figure shows **where the check belongs**; the task definition decides **what to check**.

## Reproduce this section

Start with [the inputs](input.en.md) and the pinned paper sections. Use whatever agent host can read [SKILL.md](../../SKILL.md); Markdown is enough. The example above is an editorial worked note adapted from the author's [public Harness article](https://yuzhang-zhong.github.io/blog/agent-harness-computer-use/), not a recorded agent run or a learning outcome.

Read back only the heading and caption, then the whole section. Check whether you can answer these questions without guessing:

1. What tells the system that the task is complete?
2. Where does the figure show that check?
3. Which part still depends on the task designer?

Different wording is fine. Keep the same source, figure placement, attribution, and evidence boundary.
