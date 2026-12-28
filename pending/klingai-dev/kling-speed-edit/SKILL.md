---
name: kling-speed-edit
slug: kling-speed-edit
displayName: 短视频快剪方案与补镜
version: 2.0.1
license: Apache-2.0
description: "为已拍素材规划开头、节奏、切点、字幕与 B-roll，可按需补生成缺失镜头。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 短视频快剪方案与补镜

为已拍素材规划开头、节奏、切点、字幕与 B-roll，可按需补生成缺失镜头。

## 交付流程

建立素材编号与可用入出点，先选钩子和结果画面，再安排演示和转折。逐段记录源时间码、目标时间线、声音衔接、字幕安全区和补镜缺口。

用原片可用素材先排出实际时长；没看过的素材不编时间码。区分快剪方案、实际剪辑工程和导出成片；补镜到手后检查色温、运动方向和切点，再并回时间线。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

本包按文字、首帧或首尾帧的实际输入及每段视频规格估算，逐镜汇总。

## 可灵生成入口

客户点选空缺段后用 text-video 或带首帧的 animate 补镜。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py text-video --prompt-file prompt.txt --duration 5 --aspect-ratio 9:16 --state work/text-video-01.json
python3 scripts/studio.py animate --prompt-file prompt.txt --first frame.png --duration 5 --state work/animate-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
