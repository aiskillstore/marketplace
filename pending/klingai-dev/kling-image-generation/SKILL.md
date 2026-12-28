---
name: kling-image-generation
slug: kling-image-generation
displayName: 图片生成与参考图编辑
version: 2.0.1
license: Apache-2.0
description: "从文字、单张或多张参考图生成图片，按选定区域和保持项修订画面。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 图片生成与参考图编辑

从文字、单张或多张参考图生成图片，按选定区域和保持项修订画面。

## 交付流程

判断新建、参考生成或改图。列每张参考的职责、主体锚点、允许改变的区域、画幅以及必须准确的文字。

把本轮变化写成可拍的动作或材质变化，保留上一版的主体、构图和光线。完成后核对主体数量、字形、产品轮廓与参考身份。以原图/上轮成图作为下一轮输入。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

用 image 提交文本或带 --reference 的改图，一次生成一张。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
