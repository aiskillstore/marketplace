---
name: kling-agent-creator
slug: kling-agent-creator
displayName: 创作 Agent 配置与样图
version: 2.0.1
license: Apache-2.0
description: "创建或调整创作助手的角色、工具和技能配置，可为助手生成头像或制作示范素材。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 创作 Agent 配置与样图

创建或调整创作助手的角色、工具和技能配置，可为助手生成头像或制作示范素材。

## 交付流程

从用户例句提取职责和停止条件，整理 id、name、description、prompt、tools、skills；只引用宿主真实存在并可授权的工具。配置与凭据分开保存。

Likli 提供 create_subagent / delete_subagent 时按其契约操作，按用户选定的真实 ID 管理；其他宿主导出可复核的配置草案。只在收到真实注册回执后标记安装成功。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

图片生成与修图按实际张数、分辨率及账号费率估算。

## 可灵生成入口

用户需要头像或视觉验收样张时用 image；确认头像内容及费用后再生成。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
