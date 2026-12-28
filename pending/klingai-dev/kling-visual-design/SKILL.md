---
name: kling-visual-design
slug: kling-visual-design
displayName: 视觉风格设计与样张
version: 2.0.1
license: Apache-2.0
description: "将风格意图转换为可复用的构图、色彩、光线和材质方案，按需要生成风格样张。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 视觉风格设计与样张

将风格意图转换为可复用的构图、色彩、光线和材质方案，按需要生成风格样张。

## 交付流程

从用途与目标画幅入手，给出主体、留白、视线、明暗层次、主辅色、光向和材料反射。把“有电影感”等描述改成镜头里可观察的差别。

要比较方向时每个方向写清同一组保持项，只改变一个关键变量；提交前列出每个样张的完整提示词。验收看主体层次、材质和色彩在不同镜头下能否复现。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

用 image 制作风格样张，可带多份有明确职责的参考图。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
