---
name: kling-content-understanding
slug: kling-content-understanding
displayName: 素材理解与画面返修
version: 2.0.1
license: Apache-2.0
description: "分析用户提供的图片、视频或可读关键帧，报告可见事实、时间点和问题，可按选中画面生成修订参考图。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 素材理解与画面返修

分析用户提供的图片、视频或可读关键帧，报告可见事实、时间点和问题，可按选中画面生成修订参考图。

## 交付流程

先打开真实素材或按画面变化抽取带时间码的代表帧；结合宿主读图、视频理解或本地探针。列出观察区间、主体动作、视线、空间、声音依据和不确定项；未观察区间明确标记。

多图对比逐项对齐参考与候选。返修时从观察到的问题中选一个，用问题帧作参考并明确保持项；示意图另附，不替代原始证据。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

图像主体识别按实际调用单独列费。图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

图片或视频关键帧可用 recognize 获取主体及人头分割检测；完整语义分析使用宿主识图能力。选定问题帧后可用 image --reference 生成返修示意。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/media_tools.py recognize --image source.png --state work/recognize-01.json
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --reference source.png --state work/image-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
