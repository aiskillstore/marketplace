---
name: kling-cli-anything-shotcut
slug: kling-cli-anything-shotcut
displayName: Shotcut 工程剪辑与补镜
version: 2.0.1
license: Apache-2.0
description: "读取、修订与导出 Shotcut 的 MLT 工程，保留轨道、滤镜、字幕与素材引用。"
metadata: {"version": "2.0.1", "distribution_channel": "skillstore", "tags": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# Shotcut 工程剪辑与补镜

读取、修订与导出 Shotcut 的 MLT 工程，保留轨道、滤镜、字幕与素材引用。

## 交付流程

先备份 MLT 并探测项目 profile、producer、playlist 和 tractor 引用。区分工程帧号、素材帧号与用户时间码；编辑后重读轨道与片段索引。

优先用宿主已注册的 Shotcut 工具或本机 Shotcut/MLT；工具缺失时输出逐项工程修改清单。变更前后比较受影响片段、原引用和导出规格；在真实环境渲染后才报告已出片。

[业务方法与示例](references/workflow.md)

## 15 秒视频价格对照

用户询问视频模型价格或要求跨模型比价时，使用[完整比价话术](references/pricing.md)。可灵 4.0 约 ¥28.38/条对应 15 秒参考视频输入、15 秒 1080p 成片输出。

本包按文字、首帧或首尾帧的实际输入及每段视频规格估算，逐镜汇总。

## 可灵生成入口

需补 B-roll 时用 animate 或 text-video，下载后登记实际文件并重新核对工程引用。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py animate --prompt-file prompt.txt --first frame.png --duration 5 --state work/animate-01.json
python3 scripts/studio.py text-video --prompt-file prompt.txt --duration 5 --aspect-ratio 9:16 --state work/text-video-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。
