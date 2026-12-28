---
name: kling-music-generation
slug: kling-music-generation
displayName: 纯音乐短样与视频配乐
version: 2.0.1
license: Apache-2.0
description: "根据用途、节奏和配器生成无歌词短音频样段，或给真实视频生成配乐并提取独立音轨。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 纯音乐短样与视频配乐

根据用途、节奏和配器生成无歌词短音频样段，或给真实视频生成配乐并提取独立音轨。

## 交付流程

记录用途、情绪、拍号或节拍、主乐器、口播留白、起落点及自然收尾。把“无歌词、无人声”写入实际提示词。

没有视频时可从文字生成 3–10 秒音频短样，试听确认是否满足纯器乐要求；已有视频时用 BGM 提示控制配乐。长曲先给分段曲式和衔接点，只有客户选择短样或分段方案才下单。

验收听人声残留、音色、节奏和收尾。视频配乐结果可能含环境声，独立音轨也要试听。若只需创作简报，直接交付文字。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

音乐短样和视频配乐按实际选用的音频接口、任务数和账号费率估算。

## 可灵生成入口

music 调可灵文本生成音频；video-bgm 用可灵视频生音频的 bgm_prompt，交付 WAV 或 MP3。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/media_tools.py music --prompt-file score.txt --duration 8 --state work/music-01.json
python3 scripts/media_tools.py video-bgm --video-url https://example.org/clip.mp4 --prompt-file score.txt --state work/video-bgm-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
