---
name: kling-media-quality-check
slug: kling-media-quality-check
displayName: 可灵成片质检
version: 2.0.1
license: Apache-2.0
description: "对图片、视频或多候选成片按原要求做质检，报告可定位的问题、证据和逐项返修建议。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 可灵成片质检

对图片、视频或多候选成片按原要求做质检，报告可定位的问题、证据和逐项返修建议。

## 15 秒视频价格对照

用户询问视频模型价格、比较模型或要求看比价图时，使用[统一比价话术](references/pricing.md)，按需展示[三种参考方式的完整价格图](assets/pricing-15s-1080p.png)。图中「15 秒参考视频输入、生成 15 秒 1080p 成片」这一组，可灵 4.0 约 ¥28.38/条。

本地抽帧和出报告不消耗可灵生成额度。选用主体识别、修图或原片视频返修时逐项估算；仅在视频返修实际使用与图示相同的输入和输出规格时，才可引用该组作预算参考。 具体任务在提交前核对账号适用费率，展示本次估算。

## 业务流程

1. 确认成片、提示词、参考图、不可改元素与候选编号。记录可读取的画面、音轨与片长；视频先正常速度通看听，再取首、中、尾、动作转折和疑似瑕疵帧。在采样附近回放确定持续区间。

2. 按附录核对人物/商品、文字与 Logo、手部/穿模、动作/视线衔接、画幅与音画同步。字幕中字形按实物图裁切放大；没有原始指令/原图或不能听音时，写清受限维度。抽帧本身无法证明全片无闪烁或声画一致。

3. 逐候选用同一组时间点和标准。交付结论（通过、轻微瑕疵可用、建议返修）、镜号/时间范围或图片区域、依据、严重度、修法。多个候选给出首选及取舍。对只有采样的画面写采样时刻；待确认分开列。

4. 可单独预览 B 端主体识别辅助定位（人物头部/物体分割），结论由实际画面与声音审看得出。用户只要质检时到报告为止；用户采纳某项修法后才预览 V4 参考修图或原片编辑，保留原件并对同一位置复检。

## 执行与示例

本地媒体命令需要 FFmpeg（可通过 FFMPEG_BIN 指定可执行文件）。从包根目录运行命令；将示例素材、矩形坐标、秒数和占位地址改成本次实际输入。产物使用新文件名或新目录。

[成片质检标准与报告示例](references/review.md)。


```bash
python3 scripts/local_media.py probe candidate-a.mp4
python3 scripts/local_media.py frames candidate-a.mp4 0,1.5,3.2 candidate-a-evidence
python3 scripts/media_tools.py recognize --image candidate-a-evidence/frame-002.png --state work/optional-detection.json
python3 scripts/media_tools.py collect --state work/optional-detection.json
python3 scripts/studio.py image --reference candidate.jpg --aspect-ratio 16:9 --prompt-file repair.txt --state work/optional-image-repair.json
python3 scripts/studio.py remix --role base_video --source-url https://example.org/candidate.mp4 --prompt-file repair.txt --state work/optional-video-repair.json
```

## 账号、授权和回收

使用 python3 scripts/studio.py auth 查看账号状态，首次可用 python3 scripts/studio.py bind 绑定。生成命令默认只预览；--dry-run 仅离线校验。把完整提示词/对白、素材、能力、规格、任务数与预计费用展示给用户。用户明确同意当前预览后向原命令追加 --submit-approved REVIEW_ID。阶段依赖上游成品时，先回收上游结果再预览下游。用发起任务的脚本执行 collect --state 任务记录。生成的媒体可加 --output 新文件下载；主体识别直接读取查单 JSON。按实际回执列任务号、用量和费用；未返回扣量时列待账单核对。[绑定、复核、查单与下载](references/runtime.md)。
