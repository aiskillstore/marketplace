# OSWorld 怎么知道任务真的做完了？

一个桌面 agent 说它把工作表改了名。要确认这件事，可以追问它，也可以打开文件，看标签是不是真的改了。OSWorld 用的是后面这种思路。

在 [OSWorld v2 §2.1–2.2](https://arxiv.org/html/2404.07972v2#S2)，任务不光是一条用自然语言写的指令，还给定初始状态和验收方式。图左边是怎么把任务准备好，右边是动作跑完之后看什么。

[![OSWorld 图 2：左侧是任务配置，中间是协调器，右侧是虚拟机和评估器](osworld-fig2.png)](osworld-fig2.png)

*Xie et al., 2024，[OSWorld v2，图 2](https://arxiv.org/html/2404.07972v2#S2.F2)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。从 PDF 页裁出，图内内容未改。看右侧的 evaluator：它检查任务结束后的状态。*

工作表的例子里，可查的证据是文件里的标签名。可如果用户要的是一张好读的图表，「名字对了」就不是完整的验收标准。**这张图解释验收放在哪里，具体要查什么仍得由任务来定。**

## 复跑这节

用[固定输入](input.md)和 [SKILL.md](../../SKILL.md) 写一节中文稿，再检查能不能只扫标题、图和图注就找到“完成”由什么判断。示例根据作者的 [Computer-Use Agent Harness](https://yuzhang-zhong.github.io/blog/agent-harness-computer-use/) 整理，不是对 skill 的效果评测。另有[英文示例](README.en.md)。
