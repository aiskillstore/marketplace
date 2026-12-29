---
name: kling-drama-localize
slug: kling-drama-localize
displayName: 可灵短剧出海译制
version: 2.0.1
license: Apache-2.0
description: "把中文短剧按镜拆分，替换角色、制作目标语言对白并按原片时间线交付译制成片。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 可灵短剧出海译制

把中文短剧按镜拆分，替换角色、制作目标语言对白并按原片时间线交付译制成片。

## 15 秒视频价格对照

用户询问视频模型价格、比较模型或要求看比价图时，使用[统一比价话术](references/pricing.md)，按需展示[三种参考方式的完整价格图](assets/pricing-15s-1080p.png)。图中「15 秒参考视频输入、生成 15 秒 1080p 成片」这一组，可灵 4.0 约 ¥28.38/条。

逐镜查看实际提交的素材。向可灵 4.0 提交 15 秒视频参考、输出 15 秒 1080p 时，可用同组对照说明预算。只取原片一帧做图生视频时按首帧输入估算。定妆图、TTS、数字人口播按各自任务另列。 具体任务在提交前核对账号适用费率，展示本次估算。

## 业务流程

1. 入库时读取片长和比例，确认目标语言、保留/替换的人物、环境音或 M&E 分轨。建立剧级角色表和本集时间线；各阶段记录待核、已核、产物与任务号，断点从首个未完成阶段恢复。

2. 可先用 scenes 导出候选剪点；回看片头、溶解和快速运动，人工补拆或合并。逐镜查看原片，逐条记录源入点、出点、说话者、画内/画外、动作、造型、场景和跨镜衔接。用已有时间码字幕或本地模型转写中文，对照原声回看关键对白和转场。复核遗漏、错归说话者、剧情因果后锁定剪点。

3. 译文按角色口吻和原镜窗口改写，锁定人名与称谓；按角色绑定同一授权声音。TTS 可选中英预设；其他语种导入已授权的目标语配音文件。逐句试听/测时，过长先改译文再重录。角色/场景按剧建参考档，出镜造型变化单独立版本，后续集数复用。

4. 角色替换镜头可用 V4 原片编辑：为每个授权可读的原片分镜 URL 单独传角色参考。只有本地原片时先切镜、取首帧，参考生图换造型，再由确认的首帧生成视频。正面说话特写可用单张人像和已确认的目标语人声制作数字人口播，逐镜对嘴；复杂多人镜另审视线和谁在开口。

5. 入库后依次复核拆镜、原文完整性、角色/声音、定时译文与提示词、逐镜生成、拼接全片。每个有费用的提交展示本镜预览。定向修订只动受影响镜号，连续三轮仍有问题时展示差异供用户决策。

6. 以原片剪点写 timeline.json，dialogue.at 为本镜起点后的秒数。需要完整音乐/环境声时在音频编辑器先混好授权 M&E 与新对白，以 audio 字段给本镜；含原中文的镜头清除原音。整片回听错位/漏译/双声、检查换角穿帮及总时长，交付译制 MP4、镜表、双语对照与未决项。

## 执行与示例

本地媒体命令需要 FFmpeg（可通过 FFMPEG_BIN 指定可执行文件）。从包根目录运行命令；将示例素材、矩形坐标、秒数和占位地址改成本次实际输入。产物使用新文件名或新目录。

中文转写可选已下载的 faster-whisper 模型目录与 Python 包；带时间码 SRT 可直接导入。字幕烧录需要 FFmpeg 启用 libass。 中文时间轴若无 SRT，用 --model-dir 取代 --zh-srt。

[可复制的镜头时间线示例](references/timeline.example.json)。时间线中的视频和音频路径相对 JSON 所在目录。start 是源素材入点，duration 是该镜输出秒数。按数组顺序剪接，先统一帧率和分辨率，保留宽高比并补边；缺音轨时自动补静音。带 dialogue（逐句音频和本镜内 at）或 audio（本镜完整混音）的镜头替换原声；仅要画面可设 mute 为 true。超出镜窗会报镜号。


```bash
python3 scripts/local_media.py probe source.mp4
python3 scripts/local_media.py scenes source.mp4 proposed-cuts.json
python3 scripts/local_media.py cut source.mp4 0 5 shot01.mp4
python3 scripts/local_media.py frames shot01.mp4 0,2.5 shot01-frames
python3 scripts/subtitles.py prepare source.mp4 lines.json --zh-srt source.zh.srt --snap-silence
python3 scripts/studio.py image --reference shot01-frames/frame-001.png --reference character.jpg --aspect-ratio 9:16 --prompt-file cast.txt --state work/cast.json
python3 scripts/studio.py remix --source-url https://example.org/shot01.mp4 --role base_video --reference character.jpg --prompt-file remake.txt --state work/remake.json
python3 scripts/studio.py animate --first cast.png --duration 5 --prompt-file shot.txt --state work/shot.json
python3 scripts/media_tools.py tts --language en --voice-id ai_shatang --text-file line01.txt --state work/voice01.json
python3 scripts/media_tools.py avatar --image cast.png --audio-id AUDIO_ID --audio-seconds 5 --mode std --prompt-file acting.txt --state work/lips01.json
python3 scripts/local_media.py assemble timeline.json localized.mp4
```

## 账号、授权和回收

使用 python3 scripts/studio.py auth 查看账号状态，首次可用 python3 scripts/studio.py bind 绑定。生成命令默认只预览；--dry-run 仅离线校验。把完整提示词/对白、素材、能力、规格、任务数与预计费用展示给用户。用户明确同意当前预览后向原命令追加 --submit-approved REVIEW_ID。阶段依赖上游成品时，先回收上游结果再预览下游。用发起任务的脚本执行 collect --state 任务记录。生成的媒体可加 --output 新文件下载；主体识别直接读取查单 JSON。按实际回执列任务号、用量和费用；未返回扣量时列待账单核对。[绑定、复核、查单与下载](references/runtime.md)。
