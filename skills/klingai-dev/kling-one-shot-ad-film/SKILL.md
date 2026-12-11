---
name: kling-one-shot-ad-film
description: "以真实尾帧作为下一段首帧，串行制作一镜到底式广告，保持产品方向、相机运动和接点连续。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "一镜到底广告短片视频生成"
  summary: "以真实尾帧作为下一段首帧，串行制作一镜到底式广告，保持产品方向、相机运动和接点连续。"
  tags: "github"
---

# 一镜到底广告短片视频生成

当用户要制作产品展示、品牌宣传等一镜到底式广告短片，或需要多段视频延续同一镜头的运动与主体状态时使用。
将长镜头拆段并串行生成，提取上一段真实尾帧作为下一段首帧，逐段复核产品朝向、相机运动与接点连续性。
适合重视跨段衔接的连续长镜头制作；仅需单段独立视频、普通多镜头剪辑或转场特效时，不优先使用本技能。

## 工作流程

1. 把长镜头按可复核的交接动作拆段，逐段记录机位、焦距感、动作相位和商品朝向。先确定首段的起始图。
2. 每段完成后在本地取最后一张有效帧，复核它再作为下一段的 --first。不能同时提交有承接依赖的后续段。
3. 用纯切回看片段边界，检查速度、光向和产品比例；返修中间段后，沿依赖关系重新检查后段，逐段确认再生成。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --reference product.png --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
