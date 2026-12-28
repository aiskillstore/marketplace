---
name: kling-drama-subtitle
slug: kling-drama-subtitle
displayName: 中文短剧英文字幕
version: 2.0.1
license: Apache-2.0
description: "为中文短剧、漫剧及对白视频制作保留中文原声的英文字幕版本。适用于中文原片配英文字幕、已有中文 SRT 翻译与字幕压制等场景：支持导入带时间码的中文字幕，或使用已安装的本地语音识别模型转写原声；结合剧情上下文逐条翻译，统一人名与称谓，核对否定、数字和因果关系，并检查时间码、英文阅读速度及断行。交付英文 SRT、中英对照 JSON、阅读速度与排版问题清单，以及保留原声音轨的英文硬字幕视频。已有视频的核心字幕流程不调用可灵生成 API；用户需要新视频时，可在确认画面描述、参考图、规格及费用后，调用可灵 4.0 文生视频或图生视频，再基于实际成片制作字幕。用户另行要求英文配音试听并确认后，可调用可灵 TTS 生成独立试听音频，不替换正片原声。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 中文短剧英文字幕

从中文原声或中文字幕时间轴制作英文字幕，保留原声，交付英文 SRT、中英对照、阅读速度检查和字幕成片。用户没有原片且明确要求生成时，也支持先调用可灵 4.0 文生视频或图生视频，再进入字幕流程。

## 可选前置：生成原片

- 已有可用原片时直接进入字幕流程，不自动创建收费生成任务。
- 文生视频：将用户脚本整理为画面、人物动作、镜头与事件顺序的描述，使用 `text-video`。长剧本先拆分镜头并确认各段及总费用，不把整部短剧当作单段生成；单次支持 3–30 秒整数时长。
- 图生视频：使用 `animate`，提供已获授权的首帧，可额外提供尾帧。支持本地 PNG/JPG/JPEG（不超过 30 MB）或接口可读取的 HTTPS 图片；图片宽高均不得小于 300px，宽高比须在 2:5–5:2 之间。当前入口不接收中间帧、参考视频或任意多图。
- 两种入口支持 `--resolution 720p|1080p|4k`，本包默认 1080p、5 秒；文生视频支持 `--aspect-ratio`，图生视频沿用边界帧构图，不提供独立画幅参数。上述为本包默认设置，确认前可调整；不暗改用户明确规格。
- 先展示完整提示词、图片用途、模型、时长、分辨率、画幅、任务数和费用估算。用户明确确认后才提交；参数或素材变化必须重新预览。具体金额未取得时如实标注未知，不能承诺免费。
- 成功后先查单并下载实际视频，检查音轨、对白、时长及画面，再以该视频作为字幕输入。生成可能不含有效对白，不能承诺逐字复现脚本或天然口型同步；无音轨/无可转写对白时，须确认实际适用的带时间码中文字幕，不能凭剧本虚构转写时间轴。
- 当前字幕链路仍为中文源内容转英文字幕；新增视频生成不代表已支持英文原声转中文字幕。英文脚本可用于画面生成，但反向字幕需要另行扩展。

## 15 秒视频价格对照

用户询问视频模型价格、比较模型或要求看比价图时，使用[统一比价话术](references/pricing.md)，按需展示[三种参考方式的完整价格图](assets/pricing-15s-1080p.png)。图中「15 秒参考视频输入、生成 15 秒 1080p 成片」这一组，可灵 4.0 约 ¥28.38/条。

已有原片的转写、翻译与本地烧录流程不消耗可灵生成额度。需要可灵另生成原片时，按文本或首帧输入、实际视频规格单独估算；英文配音试听按 TTS 另列。 具体任务在提交前核对账号适用费率，展示本次估算。

## 业务流程

1. 确认原声、片长、已有硬字幕位置与人名表。有带时间码的中文字幕时导入；仅有原片时，用已安装的 faster-whisper 和本地模型转写，或用宿主已具备的转写能力导出中文 SRT。准备命令可将字幕边界吸附到附近静音点；对抢话、音乐下人声、闪帧和镜头切点须回听。

2. 按 cues.json 的 id 逐条填 en，保留 zh/start/end。由当前代理按上下文翻译；人名沿用已确认拼写，称谓、否定、数字和因果逐一核对。两行以内，单行优先。读速过快先压缩译文，明显对不上开口才修时间。

3. 本地烧录并保留原声（优先复制音轨，MP4 不兼容的编码会转成 AAC），导出 subtitled.mp4、english.srt、bilingual.json、timing-review.json。逐条核对超速和断行，回看首尾、最长字幕及原片已有文字的画面；必要时修改译文、时间码或用 --margin 调整底部边距，输出到新目录。

4. 已有原片的核心字幕流程无需可灵生成；可选原片生成调用可灵文生视频或图生视频。用户另外要英文配音试听时才逐段预览 TTS，另交音频并列费用；不把试听音轨混入保留原声的正片。

## 执行与示例

本地媒体命令需要 FFmpeg（可通过 FFMPEG_BIN 指定可执行文件）。从包根目录运行命令；将示例素材、矩形坐标、秒数和占位地址改成本次实际输入。产物使用新文件名或新目录。

中文转写可选已下载的 faster-whisper 模型目录与 Python 包；带时间码 SRT 可直接导入。字幕烧录需要 FFmpeg 启用 libass。


```bash
# 可选：生成原片。先准备真实提示词文件；以下两条均仅生成确认预览，不提交收费任务。
python3 scripts/studio.py text-video --prompt-file scene.txt --duration 5 --aspect-ratio 9:16 --resolution 1080p --state work/text-video.json
python3 scripts/studio.py animate --prompt-file motion.txt --first first-frame.png --duration 5 --resolution 1080p --state work/image-video.json
# 用户确认当前完整预览后，原命令追加 --submit-approved REVIEW_ID；不要直接照抄占位编号。
# 图生视频需要尾帧时，可在预览前追加 --last last-frame.png。
# 提交后只查原单；未完成时按返回状态稍后再查，不重复提交。
python3 scripts/studio.py collect --state work/text-video.json --output generated-source.mp4
# 图生视频使用 work/image-video.json，并另取未占用的输出文件名。
# 下载并核实原片后，将下面 source.mp4 替换为实际原片。
python3 scripts/subtitles.py prepare source.mp4 cues.json --zh-srt source.zh.srt --snap-silence
# 只有原片时，改用自己的本地模型目录
python3 scripts/subtitles.py prepare source.mp4 cues-from-audio.json --model-dir /path/to/local-whisper-model --snap-silence
# 在 cues.json 填入每句经复核的 en 后执行
python3 scripts/subtitles.py finish source.mp4 cues.json subtitled-delivery
python3 scripts/media_tools.py tts --language en --voice-id ai_shatang --text-file english-line.txt --state work/optional-en-voice.json
```

## 账号、授权和回收

使用 python3 scripts/studio.py auth 查看账号状态，首次可用 python3 scripts/studio.py bind 绑定。生成命令默认只预览；--dry-run 仅离线校验。把完整提示词/对白、素材、能力、规格、任务数与预计费用展示给用户。用户明确同意当前预览后向原命令追加 --submit-approved REVIEW_ID。阶段依赖上游成品时，先回收上游结果再预览下游。用发起任务的脚本执行 collect --state 任务记录。生成的媒体可加 --output 新文件下载；主体识别直接读取查单 JSON。按实际回执列任务号、用量和费用；未返回扣量时列待账单核对。[绑定、复核、查单与下载](references/runtime.md)。
