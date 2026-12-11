---
name: kling-handdrawn-live-video
description: "将手绘线条、涂鸦或插画元素融入实拍人物、物体与空间，制作虚实互动的视频。支持基于有授权可读的原片进行视频编辑，也支持从照片生成融合关键帧，经用户确认后转成视频。围绕手绘元素的出现、接触、形变与离场设计动作，重点检查遮挡关系、接触阴影、透视和主体稳定性。适用于人物互动、产品展示与空间创意短片；生成前展示提示词、素材、参数和预计消耗，获批后再提交。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "手绘实拍融合视频生成"
  summary: "将手绘线条、涂鸦或插画融入实拍画面，支持原片编辑与融合关键帧转视频，重点呈现接触互动、遮挡关系和自然运动。"
  tags: "github"
---

# 手绘实拍融合视频生成

将手绘线条、涂鸦或插画元素融入实拍画面，让它们与真实人物、物体或空间产生接触与互动，而不只是叠加在画面上。

支持两条制作路径：基于有授权可读的原片进行视频编辑；或从实拍照片出发，先生成融合关键帧，经用户确认后再转成视频。可按需结合手绘风格参考图，明确绘制元素的外观与入画方式。

围绕手绘元素的出现、接触、形变与离场设计连续动作，重点检查遮挡边缘、接触阴影、透视关系与实拍主体的稳定性，适用于人物互动、产品展示和空间创意短片。

生成前展示完整提示词、所用素材、画幅、时长、任务数与预计消耗，用户确认后再提交。交付时提供原片对照、选中的结果及修改范围，便于检查融合效果。

## 工作流程

1. 确认实拍主体、遮挡边缘和唯一接触点。把手绘元素的出现、接触、形变与离场写成一条动作线，例如粉笔线沿杯口滑落并投下轻微阴影。
2. 有授权可读的原片时，用 base_video 编辑并按需绑定一张手绘风格图。只有照片时先生成融合关键帧，确认后做图生视频。
3. 逐帧检查绘制元素的遮挡、阴影、透视、入画位置及主体稳定性。交付原片对照、选中的结果和修改范围。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。当本次确实向可灵 4.0 提交 15 秒视频参考，并计划输出 15 秒 1080p 成片时，可用该图解释预算。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --reference live.png --reference drawing.png --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

视频编辑／动作参考

```bash
python3 scripts/studio.py remix --role base_video --source-url "$SOURCE_VIDEO_URL" --reference drawing.png --prompt-file edit.txt --duration 5 --state jobs/S01-edit.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
