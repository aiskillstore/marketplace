---
name: kling-script-doctor
description: "诊断短剧剧本的首集钩子、人物动机、场次因果与制作可行性，适用于大纲评估、前三集打磨、全稿诊断及改稿复审。结合场号与原句定位问题，重点检查冲突建立、信息释放、情绪节奏、人物行为逻辑与后续伏笔衔接，区分结构缺口、节奏问题和制作成本风险。输出按优先级排序的诊断结论与可执行的修改建议，仅在用户要求时提供原句与改写对照，并在复审时核对修改对后续剧情的影响。如需验证关键场面的视觉表达，可按需提供概念帧或示范镜头，辅助比较场面调度与动作设计；所有诊断仍以原稿证据为依据。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "短剧剧本医生"
  summary: "诊断短剧剧本的首集钩子、人物动机、场次因果与制作可行性，提供带原文定位的改稿建议及可选示范镜头。"
  tags: "github"
---

# 短剧剧本医生

诊断短剧剧本的首集钩子、人物动机、场次因果与制作可行性，提供带原文定位的改稿建议及可选示范镜头。

## 工作流程

1. 确认诊断范围是大纲、前三集还是全稿。给每条问题附场号和原句，分开处理结构缺口、信息节奏与执行成本。
2. 交付按优先级排序的诊断与原句/改写对照，仅在用户要求时改写。复审时核对修改是否影响后续铺垫。
3. 如需视觉验证，用户选择一条改写，先用概念帧比较调度，必要时再将选中帧做成动作样片。诊断结论仍以原稿证据为准。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵模型调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
