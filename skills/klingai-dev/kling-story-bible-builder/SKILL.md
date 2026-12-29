---
name: kling-story-bible-builder
slug: kling-story-bible-builder
displayName: 故事设定集与概念图
version: 2.0.1
license: Apache-2.0
description: "建立可跨集复用的世界观、人物关系与时空规则，按确认的设定生成概念图。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 故事设定集与概念图

建立可跨集复用的世界观、人物关系与时空规则，按确认的设定生成概念图。

## 交付流程

先区分原作事实、作者确定的设定和待决定项。整理一句话前提、年代、地点、角色欲望、关系、阵营、世界规则与禁例。

给重要设定稳定编号，列关联角色、场景、首次出现和跨集影响。局部改设定时先找矛盾，只修涉及的关系与时间线。一个视觉假设对应一个待确认概念图。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

用 image 将指定角色或地点可视化；用已锁定的设定图作 --reference。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
