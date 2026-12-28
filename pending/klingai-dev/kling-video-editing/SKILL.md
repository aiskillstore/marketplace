---
name: kling-video-editing
slug: kling-video-editing
displayName: 视频剪辑与素材补制
version: 2.0.1
license: Apache-2.0
description: "把真实素材编排成有字幕与声音的时间线，按需补镜、补旁白并导出。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 视频剪辑与素材补制

把真实素材编排成有字幕与声音的时间线，按需补镜、补旁白并导出。

## 交付流程

先探测素材时长、帧率、分辨率与音轨。建立表格区分源片入出点和成片位置，核对剪切、画幅、转场、字幕及混音。

在能运行的剪辑器或 FFmpeg 中按表装配；先导出短预览，再核对黑帧、静音、字幕遮挡和首尾。已有工程另存副本；缺少剪辑环境时交付可执行剪辑单和素材缺口。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

本包按文字、首帧或首尾帧的实际输入及每段视频规格估算，逐镜汇总。语音合成按实际提交的文本段数和账号费率估算。

## 可灵生成入口

点选缺镜时用 animate 或 text-video；旁白独立用 tts。把真实下载结果放回指定轨道。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py animate --prompt-file prompt.txt --first frame.png --duration 5 --state work/animate-01.json
python3 scripts/studio.py text-video --prompt-file prompt.txt --duration 5 --aspect-ratio 9:16 --state work/text-video-01.json
python3 scripts/media_tools.py tts --text-file narration.txt --language zh --voice-id genshin_vindi2 --speed 1.0 --state work/tts-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
