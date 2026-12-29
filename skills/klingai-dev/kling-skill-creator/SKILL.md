---
name: kling-skill-creator
slug: kling-skill-creator
displayName: 创作 Skill 编写与样例验收
version: 2.0.1
license: Apache-2.0
description: "从真实业务用例编写或更新独立 Skill，生成 SKILL.md、必要资源和可验证的示例。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 创作 Skill 编写与样例验收

从真实业务用例编写或更新独立 Skill，生成 SKILL.md、必要资源和可验证的示例。

## 交付流程

以触发请求、输入、交付物和失败分支为骨架，保留原包资源和可兼容入口。只写确实存在的依赖，用正例、缺素材例和取消例核对触发与交付。

先生成真实文件并校验 frontmatter、相对路径、命令和 ZIP 根入口。宿主支持安装或绑定时查看实际回执；缺少注册工具则交付文件。样例图和演示片要能追溯到真实任务或标为占位。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

本包的视频生成按文本输入、实际时长和输出规格估算。图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

用户要生成演示素材时，按用例使用 image 或 text-video。仅撰写、打包或校验不产生媒体任务。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
python3 scripts/studio.py text-video --prompt-file prompt.txt --duration 5 --aspect-ratio 9:16 --state work/text-video-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
