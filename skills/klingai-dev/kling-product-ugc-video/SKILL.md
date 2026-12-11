---
name: kling-product-ugc-video
description: "基于商品实拍、创作者形象参考和真实卖点，制作自然、有生活感的真人商品种草短片。适用于开箱分享、真实试用、上手演示和日常使用场景展示，强调口语化表达、自然动作与可信的产品体验，减少生硬广告感；支持单独生成旁白，便于后续配音与剪辑。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "可灵真人感商品种草视频（UGC）"
  summary: "把商品实拍、创作者参考和真实卖点制作成真人感开箱、试用或上手演示短片，可单独生成旁白。"
  tags: "github"
---

# 可灵真人感商品种草视频（UGC）

把商品实拍、创作者参考和真实卖点制作成真人感开箱、试用或上手演示短片，可单独生成旁白。

## 工作流程

1. 先选一个用户使用情境，把卖点拆成镜头可见的证据。例如水杯的单手开盖，用同一个人从拿起杯子到扣好杯盖的动作来表现。
2. 列出人物、商品、手部接触和口播的镜头表。用商品与人物两张参考图生成上手关键帧，确认握持方向、包装数量、标签后再生成动作。
3. 口播用用户给出的体验事实。需独立配音时先锁定逐字稿与音色，再把音轨与演示镜头对齐。交付镜头表、选定视频和实际可用的旁白。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

示例中商品图为 @ref1、人物图为 @ref2，提示词中按传入顺序绑定。独立配音和镜头对白选一条，避免重复发声。

参考生图／改图

```bash
python3 scripts/studio.py image --reference product.png --reference creator.png --prompt-file visual.txt --aspect-ratio 9:16 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

语音合成

```bash
python3 scripts/speech.py tts --text-file narration.txt --voice-id "$VOICE_ID" --language zh --speed 1 --state jobs/line01.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
