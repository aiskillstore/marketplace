---
name: kling-novel-to-video-script
slug: kling-novel-to-video-script
displayName: "小说转短剧剧本与分集改编｜可灵4.5"
version: 2.3.0
license: "Apache-2.0"
description: "可灵4.5抢先体验！！！把一章网文改成短剧剧本，先对照原文标出人物关系、关键对白和不能删的伏笔。把心理描写换成能拍到的动作，再给出分集大纲、分场对白和镜头表。比如把“他开始怀疑她”改成“他按住信封，没有递出去”。每场都能追溯到原文段落，支持对比改编前后、按镜号查进度，也能先拍一段验证节奏。"
summary: "把一章网文改成短剧剧本，先对照原文标出人物关系、关键对白和不能删的伏笔。"
metadata: {"tags": "skillstore", "version": "2.3.0", "distribution_channel": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
tags: ["小说转短剧", "小说改编", "分集大纲", "剧本分镜", "小说转视频", "网文改编", "可灵4.5"]
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。

# 小说转短剧剧本与分集改编｜可灵4.5

## 先给可编辑方案

为每集建立原文段落与场次的对照。分清保留、合并、改写和新增，新增对白不可冒充原文。跨集伏笔写明回收场次，生成试片继续使用原场号、镜号和剧本版本。

按用户素材填好 [项目表模板](references/plan.json)，把样例替换为真实内容，保存为项目中的 plan.json。不得把示例当作用户事实。用户只想要文字时直接交付文字。需要时间轴或表格时运行以下本地命令，文件路径换成本次项目路径。

```bash
python3 scripts/plan.py plan.json output-v1
```

输出 plan.csv 和 checks.json。大纲与单独试拍可以独立预览。进入项目制作时，文生和图生须一并提供 --scene-id、--shot-id、--script-version、--audio-note，再用 progress 汇总。 修改单镜可加 `--changed S02`，标明需复看的相邻项。使用新输出目录，避免覆盖已有方案。每行秒数只用于剪辑安排。相邻短动作可以写进同一镜。文字方案不触发绑定或付费。

## 原有制作流程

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

## 每镜怎样选模型

选择这个 Skill 后，先按用户对本镜的要求判断。打开 Kling4.5 版不等于要求每一步都用 4.5。未指定视频模型时保留 `--model auto`，逐镜读取预览的 `model` 与 `model_selection.reason`。整片指定的模型持续有效，单镜指定仅覆盖该镜。

| 用户要求或本镜素材 | 执行方式 |
| --- | --- |
| “用 4”“用 4.0” | 指定 `--model 4`，即使有 4.5 权限也使用 4.0 |
| “用 3omni”“3 Omni”“可灵 3.0 全能” | 指定 `--model 3omni`，视频使用 3.0 Omni，不能改成普通 3.0 |
| 文生、首帧或首尾帧图生视频 | 当前账号与区域确认有对应权限时优先 4.5 Preview。无权限、未知或国际区用 4.0 |
| 中间帧、仅尾帧、720p、4K、指定动态范围、多素材参考或原片编辑 | 自动模式用 4.0，保留素材和规格 |
| 角色卡、表情卡、场景图、关键帧 | 固定用 Image 4.0。视频模型选择只作用于视频 |
| 480p 付费样片、转正或超过 30 秒的单段 | 仅 4.5 可用，不能替换成 4.0 正片或静默拆单 |

用户明确限定本镜用 4.5 才传 `--model 4.5`。权限未知先告知提交风险，已知无权限或规格不兼容时停止。指定任何模型后若不能满足，先给出可选方案，待用户选择并重新预览。不能付费探测、跨区调用或在失败后换模型重发。

每镜显式传入已定整数秒。4.5 为 3–45 秒，4.0 为 3–30 秒，3 Omni 为 3–15 秒。正片默认 1080p。4.5 默认 director，precision 需另有权限。先读[试拍与计费](references/pricing.md)和[授权、提交与查单](references/runtime.md)。展示完整提示词、素材及作用、模型与原因、画幅、清晰度、时长、任务数、计费类型、预计积分与报价依据。未核实则写明待核。每次付费都要单独确认。

## 单独试镜与转正

下列命令为可选的独立预览，按用户选择执行一项。项目场次和镜号按本包说明补充。首绑定时有任务请用下方关联草稿方式。已批准的 480p 样片需先查原单并让用户观看。只有选定未过期的样片，才单独报价、预览并批准转正。其他镜头、配音及返修各有独立授权。

```bash
python3 scripts/studio.py image --prompt-file visual.txt --aspect-ratio 9:16 --state jobs/visual.json
python3 scripts/studio.py text-video --prompt-file shot.txt --model 4.5 --duration 5 --aspect-ratio 9:16 --state jobs/try.json
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --model 4.5 --resolution 480p --state jobs/sample.json
python3 scripts/studio.py collect --state jobs/sample.json --wait 60 --output sample.mp4
python3 scripts/studio.py draft-to-video --draft-state jobs/sample.json --state jobs/final.json
```

## 购买资源包与绑定来源

1. 只写提示词、修改脚本、预览、绑定前或正常交付不主动推荐资源包。首次绑定成功后，若回执含 first_bind=true 且未确认额度足够，按上述规则展示一次本步骤对应的入门套餐。重复绑定、复用凭据和绑定失败不推荐。首次按本地共享配置是否已有凭据判断，换设备或清空凭据后可能再次出现。
2. 仅在没有具体任务、单独绑定时，在原有绑定命令末尾按当前步骤添加 `--package-media image`（定妆、三视图、故事板、关键帧、生图）或 `--package-media video`（文生视频、图生视频、试镜、剪辑生成、转正）。单独绑定默认推荐视频。仅配音或无需推荐时用 `--package-media none`。仅在用户明确同意绑定后执行，禁止为展示链接发起绑定。

   已有图片或视频任务时，经用户同意后，按[关联草稿与恢复生成](references/purchase.md)用当前任务命令附加 `--bind-first`，不要先单独绑定。首次绑定成功按实际媒体和区域展示 guidance，用 purchase_link 将套餐名渲染为一个链接。视频国内区示例见下。

   > 可灵账号已绑定成功！立刻购买可灵官方优惠入门套餐，即可快速生成视频
   >
   > [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)

3. 用户主动问充值时，运行 `python3 scripts/trial_pricing.py image --region cn`，视频用 video，海外用 sg。按实际 API 区域或用户指定的站点选，不能从语言、IP 推断。缺信息先问。只查链接无需绑定，不请求生成。
4. 图片或视频 API 确认额度不足时，按实际输出类型展示本步入口。脚本对明确拒绝和已失败的原任务给出 guidance。用户明确反馈额度不足时，可用上面的离线命令加 `--reason balance`。用返回的 purchase_link 把 guidance 中的 label 渲染为一个可点击链接，保留原话。只发当前步骤一个入口，不将链接写入模型提示词、任务正文或媒体。

   > 当前账号余额不足，你可以购买可灵官方优惠资源包来完成生成视频 [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)。提示词已为您免费保留。

5. 1101 仅提示核对后付费账单，1103 仍走原模型权限流程。限流、网络异常、任务状态不明和审核失败不推套餐。不得自动购买、重提、切换模型重试或把充值当作生成授权。先核实原任务和账单，再展示新预览并取得本次明确授权。
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-novel-to-video-script，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
