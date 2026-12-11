---
name: kling-novel-to-video-script
description: "将小说章节、片段或故事梗概改编为适用于短剧、漫剧及剧情短片的可表演剧本。梳理人物身份与关系、关键事件、故事因果和伏笔，保留原作核心设定与基调，将心理描写转化为可见动作、人物对白或必要的画外音，按内容体量与目标时长组织分集、分场，并检查剧情连续性和角色知情范围。可配套输出人物小传、剧情大纲与改编说明；用户确认剧本后，可按需将指定场次拆解为视频镜头，通过可灵生成场景概念图与单镜头或少量镜头试片。付费生成前须确认素材、参数、声音要求与预计费用，不默认生成整集或完整成片。"
license: Apache-2.0
metadata:
  version: 2.0.2
  distribution_channel: "github"
  openclaw: {"requires": {"bins": ["python3"]}}
  display_name: "小说转视频脚本"
  summary: "将小说改编为保留关键因果与人物关系的分集、分场剧本，并可在用户确认后为指定场次生成概念图与视频试片。"
  tags: "github"
---

# 小说转视频脚本

将小说章节、片段或梗概改编为可表演剧本。默认交付文字；仅在用户明确要求时，将已确认场次延伸为概念图、单镜头或少量镜头视频试片。视频片段不等于完整短剧，不承诺自动剪辑、配音、字幕、口型同步或整集成片。

## 工作流程

1. 核对原文范围，标注事实锚点、人物关系、关键动作和不可丢失的台词意图，将心理描写转成可见行为或必要画外音。
2. 交付分集或分场剧本，写清场号、地点、时间、人物、行动和对白。只要文字时，在剧本及修订记录处结束，不触发媒体生成。
3. 用户需要概念图时，选择场号，确认角色参考、光线、空间和构图，再按下文预览、审批、生成。
4. 用户明确要视频时，以已确认的剧本版本和场号为依据，按[场景试片流程](references/video-workflow.md)拆解镜头。已有可用剧本也可直接进入本步，不要求重新提交小说。
5. 每镜列出角色、环境、动作、镜头运动、参考素材、声音要求和时长。多镜头建议先做一个代表性镜头；不得未经同意把整场戏压成一段或改写关键因果。
6. 展示完整提示词、全部素材及其用途、任务数、各项参数和预计费用。用户明确批准当前版本后才逐项提交，按原任务记录查单、下载、核验与交付。

小说改编规则见[制作参考](references/workflow.md)。镜头表、进度记录、验收与声音边界见[场景试片流程](references/video-workflow.md)。

## 可灵视频模型调用

从安装目录运行以下入口。文件名均须替换为项目中的真实输入；每条命令只预览一个任务，不会自动生成。API 路径与现有同系列视频包保持一致，但本版本未做真实付费联调；可用性、时长和区域权限仍以当前账号服务端校验为准。不要宣称本地校验等于线上生成成功。

### 概念图／参考改图

```bash
python3 scripts/studio.py image --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

需要外观参考时可追加 `--reference 已确认的图片路径或HTTPS地址`，最多十张。

### 文生视频：单镜头试片

```bash
python3 scripts/studio.py text-video --prompt-file shot01.txt --duration 5 --aspect-ratio 16:9 --scene-id 1-1 --shot-id 1-1-01 --script-version v1 --audio-note "仅验证画面；声音未承诺" --state jobs/shot01.json
```

### 图生视频：以确认图为首帧

```bash
python3 scripts/studio.py animate --prompt-file shot02.txt --first scene01.png --duration 5 --scene-id 1-1 --shot-id 1-1-02 --script-version v1 --audio-note "仅验证画面；声音未承诺" --state jobs/shot02.json
```

可用 `--last 已确认的尾帧图片` 指定尾帧。此入口不接受独立画幅参数，构图沿用输入图片；有明确画幅要求时先核对首尾帧，不得静默忽略。声音备注只用于审批和记录，不会变成模型声音控制参数；精确台词、音色或静音要求没有可靠制作方案时不得提交。

### 批准、查单与进度

- 将预览完整展示给用户，收到明确同意后，仅给同一条命令追加 `--submit-approved <review_id>`；改动提示词、素材、参数、剧本版本、镜头归属或声音备注后重新预览。
- 每镜使用独立且固定的 `--state`。已有记录必须先查原单，不通过换文件名重投。
- 查询并下载：`python3 scripts/studio.py collect --state jobs/shot01.json --output clips/shot01.mp4`。查询不会创建新任务。
- 按[场景试片流程](references/video-workflow.md)创建镜头清单后，只读汇总：`python3 scripts/studio.py progress --plan video-plan.json`。此命令不批量提交，也不联网查询；状态以最近一次 collect 保存的结果为准。
- 账号、费用、异常恢复和下载说明见[运行说明](references/runtime.md)。失败、超时、提交状态不明时不自动重新付费提交；重做须重新说明成本并取得批准。

## 15 秒视频价格对照

用户询问视频模型价格或要求比价图时，参考[比价话术](references/pricing.md)，按需展示[价格对照图](assets/pricing-15s-1080p.png)。它仅用于跨模型比较，不能代替本次账号、镜头参数对应的报价；拿不到报价时明确金额待核对，不宣称免费或估造金额。
