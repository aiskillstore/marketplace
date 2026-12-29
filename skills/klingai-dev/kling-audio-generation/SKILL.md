---
name: kling-audio-generation
slug: kling-audio-generation
displayName: 独立语音合成 TTS
version: 2.0.1
license: Apache-2.0
description: "将确认的中文或英文文稿按音色 ID 合成独立语音，可查看随包预设音色并下载音频。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 独立语音合成 TTS

将确认的中文或英文文稿按音色 ID 合成独立语音，可查看随包预设音色并下载音频。

## 交付流程

保留原文，把多音字、品牌名、数字读法和停顿列给用户复核。按语义分段，每段不超过 1000 字符，每段独立确认。

先列音色、语种、语速和对应文稿；试听仍是一次合成请求。结果交付音频 URL 或文件、音频 ID、实际时长和回执用量。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

语音合成按实际提交的文本段数和账号费率估算。

## 可灵生成入口

用 voices 查看本地预设表，用 tts 合成。独立绑定或环境凭据均可用。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/media_tools.py tts --text-file narration.txt --language zh --voice-id genshin_vindi2 --speed 1.0 --state work/tts-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
