---
name: kling-web-research
slug: kling-web-research
displayName: 创作资料研究与有声摘要
version: 2.0.1
license: Apache-2.0
description: "检索和核对创作选题资料，交付带出处的摘要，可朗读已确认的研究结论。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 创作资料研究与有声摘要

检索和核对创作选题资料，交付带出处的摘要，可朗读已确认的研究结论。

## 交付流程

先确定事实问题、地区与日期，优先官方或一手来源；用已提供的浏览或检索能力打开原文，记录标题、链接、发布日期与支持的具体说法。

区分直接证据、交叉验证与待核项。缺少检索能力时只整理给定资料并说明覆盖范围。有声版以已核实文字为底稿，保留关键限定。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

语音合成按实际提交的文本段数和账号费率估算。

## 可灵生成入口

仅在需要有声简报时对已确认摘要用 tts；网页检索由宿主完成。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/media_tools.py tts --text-file narration.txt --language zh --voice-id genshin_vindi2 --speed 1.0 --state work/tts-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
