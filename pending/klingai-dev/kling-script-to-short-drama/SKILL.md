---
name: kling-script-to-short-drama
description: "面向 AI 短剧与短漫剧的按集制作，串联剧本整理、角色与场景设定、镜头拆解、关键帧制作和视频生成流程。根据剧本建立角色三视图、服装版本和场景多向视角，记录人物、门窗与道具的位置关系，支持跨镜头、跨剧集复用设定。以选定的角色和场景素材为参考逐镜制作，重点检查人物朝向、动作承接与声音归属，帮助保持连续镜头的视觉一致性与叙事连贯性。支持按集回放检查，并仅对用户选中的问题镜头重新生成；交付剧集、镜头对照表与原任务号，为每集保留可续查的生成记录，便于后续修改与版本管理。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "AI短漫剧一站式制作"
  summary: "按集制作 AI 短剧，从剧本整理角色三视图、场景锚点和连续镜头，为每集保存可续查的生成记录。"
  tags: "github"
---

# AI短漫剧一站式制作

按集制作 AI 短剧，从剧本整理角色三视图、场景锚点和连续镜头，为每集保存可续查的生成记录。

## 工作流程

1. 将每集建为独立目录。先定角色三视图、常服和场景四向视角，记录角色相对门窗、道具的位置。
2. 把已选定的角色与场景作为参考，逐镜制作关键帧，再生成视频。跨集复用角色设定，每次换装或换景登记新版本。
3. 按集回放，检查角色方向、承接动作和声音归属；只重新提交用户选中的问题镜头。导出剧集、镜头对照表和原任务号。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --reference cast.png --reference set.png --prompt-file visual.txt --aspect-ratio 9:16 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
