---
name: kling-ai-drama-review-overseas
description: "面向海外发行与客户交付场景，结合目标市场、语言版本、剧本及客户验收规范，对视频短剧开展质量审核与本地化检查。覆盖字幕与对白表达、人物及服装道具一致性、动作表情、画面瑕疵、镜头剪辑、配音音效，以及时长、画幅等技术交付指标；基于实际视频或采样帧记录问题位置、证据、严重程度和整改建议，输出验收结论、问题清单与复检要求，并明确抽样范围及待复核项。经用户确认后，可按需制作本地化示范图或修改样片，辅助返修沟通与效果验证。"
license: Apache-2.0
metadata:
  version: 2.0.1
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "海外视频短漫剧质量验收"
  summary: "按目标市场与客户规范验收海外短漫剧，检查字幕对白、音画质量与交付指标，输出问题清单及整改建议，可按需制作本地化修改样片。"
  tags: "github"
---

# 海外视频短漫剧质量验收

面向海外发行与客户交付场景，结合目标市场、语言版本、剧本及客户验收规范，对视频短剧开展质量审核与本地化检查。覆盖字幕与对白表达、人物及服装道具一致性、动作表情、画面瑕疵、镜头剪辑、配音音效，以及时长、画幅等技术交付指标；基于实际视频或采样帧记录问题位置、证据、严重程度和整改建议，输出验收结论、问题清单与复检要求，并明确抽样范围及待复核项。经用户确认后，可按需制作本地化示范图或修改样片，辅助返修沟通与效果验证。

## 工作流程

1. 记录语言、地区、字幕版本与客户交付规范。先测技术参数，再看真实帧或片段，区分本地化表达问题与编码放映问题。
2. 使用附带的 scripts/extract_frames.py 在可用的 FFmpeg/ffprobe 环境采样。报告记录时间码、证据、严重性与复检要求，覆盖范围不足时注明抽样情况。
3. 仅在用户点选时生成本地化示范图或动作样片。回看字幕安全区、表演语境和视觉连续性，交付验收表和独立示范素材。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

本地取样示例：

```bash
python3 scripts/extract_frames.py --video episode.mp4 --out-dir evidence --max-frames 24
```

## 15 秒视频价格对照

用户询问视频模型的价格或要求看比价图时，参考[比价话术](references/pricing.md)，并按需展示[价格对照图](assets/pricing-15s-1080p.png)。本包按实际提交的首帧或文本等输入估算生成费用。用户给了原片但只取其中一帧时，按图片输入处理。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --reference review-frame.png --prompt-file visual.txt --aspect-ratio 9:16 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。
