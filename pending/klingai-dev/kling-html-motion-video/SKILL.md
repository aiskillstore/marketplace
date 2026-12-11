---
name: kling-html-motion-video
description: "将用户提供的文案、图片和视频素材制作成图文动效短片，适用于产品介绍、活动宣传、品牌展示和信息讲解等场景。支持梳理分镜与各幕时长，编排标题、正文、图片、几何元素的进出场动画及转场，构建可修改文案、配色、素材和节奏的 HTML 时间轴工程；在本地渲染环境验证通过后导出 MP4，并交付可编辑源文件与素材。缺少背景图或动态片段时，可按需调用可灵生成素材，提交前展示提示词、参数和预计消耗并获得用户确认。成片前检查中文字体、素材加载、画幅、总时长、动画与音轨；本地依赖不满足或在 Web 端使用时，不承诺视频导出。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "图文动效视频生成"
  summary: "把文案和素材制作成可编辑 HTML 时间轴与本地渲染视频，可按需生成缺少的背景图或动态素材。"
  tags: "github"
---

# 图文动效视频生成

把文案和素材制作成可编辑 HTML 时间轴与本地渲染视频，可按需生成缺少的背景图或动态素材。

## 工作流程

1. 盘点文案、已有图像和目标画幅。先核验本地渲染器、字体和视频编码依赖，用最短工程验证 MP4 的实际输出。
2. 为每一幕记录稳定 ID、起止时间和素材路径。几何与文字动画由 HTML 工程完成，明确缺图或动态片段时才单独预览可灵任务。
3. 将已获批媒体放回工程，验证总时长、字体加载、进出场和最后一帧，再交付可编辑源文件、素材与渲染结果。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵模型调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
