---
name: kling-product-ugc-video
slug: kling-product-ugc-video
displayName: 真人感UGC商品种草｜可灵4.5开箱视频与AI短片创作
version: 2.3.2
license: Apache-2.0
description: "可灵4.5抢先体验！！！给一张商品图和真实卖点，选择开箱、试用、测评或真人口播，制作一条像日常分享的 UGC 商品种草视频。先看按秒对照的画面和台词，再把怎么拿、怎么打开、怎么用拍清楚。比如介绍随行杯，先拍手指翻起提手，再拉远展示单手提杯。测评结论由你提供真实使用结果，也可以单独生成旁白，或只重拍一个产品演示镜头。"
summary: "选择开箱、试用、测评或真人口播，按秒对照画面与台词。"
metadata: {"tags": "skillstore", "version": "2.3.2", "distribution_channel": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
tags: ["真人感UGC", "UGC商品种草", "AI短片创作", "开箱视频", "产品演示", "种草视频", "可灵4.5"]
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 真人感UGC商品种草｜可灵4.5开箱视频与AI短片创作

## 快速开始

给出开箱、试用、测评、真人口播四种选择。先核对可证实的事实，再分别展示每段时间、画面和口播，允许单独改一句或一镜。

mode 取开箱、试用、测评、真人口播。product、fact、use 分别是商品、核实卖点、操作顺序。测评的 result 只能填真实结果，缺失时结论留空，先索取依据。示例 15 秒，按用户时长重排。生成演示不得冒充实测。仅选定的画面进入首帧与 animate 预览，旁白另行确认。

需要上述功能时，按[输入示例](examples/brief.json)将本次信息写入项目副本，示例仅用于演示。运行 `python3 scripts/quickstart.py job/brief.json --out job/plan.json`，已有文件改用新版本名。把结果整理为用户可读的表格或分镜，明确待补项和可选下一步。用户只要文字时到此结束。草稿不代表用户已选定素材或授权扣费；绑定、核价和逐项确认仍按下文执行。

## 制作流程

## 视频选型与确认

先核对已选首帧中的商品和手部位置。按真实使用顺序写动作，例如“前 2 秒手指按住杯盖，接着单手开盖，最后 1 秒让杯口停在镜头中央”。不虚构功效或体验。只写脚本无需绑定，单独配音使用原 TTS 流程，不推荐图像或视频套餐。

- 首帧、首尾帧图生视频（`animate`）默认使用 `--model auto`。有当前账号与当前操作的有效权限依据、且参数兼容时优先用可灵 4.5 Preview。权限未知、被拒或规格不支持时，预览可用的 4.0 方案。生图和参考改图使用可灵 Image 4.0。
- 视频默认 5 秒、1080p。4.5 支持 3–45 整秒，可用 `--resolution 480p` 试拍。默认导演模式，按时间写清动作与运镜。需要精确模式时用 `--prompt-mode precision`。4.0 支持 3–30 秒，720p 使用 4.0。若不可兼容，先请用户选择改规格或拆镜，不擅自截短、放大或换模式。
- 用户明确指定时用 `--model 4.5` 或 `--model 4.0`。预览需展示实际模型、选型依据、完整提示词、素材、时长、分辨率、任务数量及预计费用。变更模型、绑定或切换账号后，重新预览并等待用户明确批准。仅绑定、查询套餐或写提示词不产生生成任务。
- 一次确认只提交一次。权限拒绝不引导购买，不自动降级重投。超时、响应不明确时只核对原单。新任务须单独确认。


把商品实拍、创作者参考和真实卖点制作成真人感开箱、试用或上手演示短片，可单独生成旁白。

## 工作流程

1. 先选一个用户使用情境，把卖点拆成镜头可见的证据。例如水杯的单手开盖，用同一个人从拿起杯子到扣好杯盖的动作来表现。
2. 列出人物、商品、手部接触和口播的镜头表。用商品与人物两张参考图生成上手关键帧，确认握持方向、包装数量、标签后再生成动作。
3. 口播用用户给出的体验事实。需独立配音时先锁定逐字稿与音色，再把音轨与演示镜头对齐。交付镜头表、选定视频和实际可用的旁白。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。

## 15 秒视频价格对照

核价时查看[价格说明](references/pricing.md)，按本次实际模型、输入类型、分辨率、时长和账号费率估算。

## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

示例中商品图为 @ref1、人物图为 @ref2，提示词中按传入顺序绑定。独立配音和镜头对白选一条，避免重复发声。

参考生图／改图

```bash
python3 scripts/studio.py image --reference product.png --reference creator.png --prompt-file visual.txt --aspect-ratio 9:16 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --model auto --resolution 1080p --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

语音合成

```bash
python3 scripts/speech.py tts --text-file narration.txt --voice-id "$VOICE_ID" --language zh --speed 1 --state jobs/line01.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。

## 购买资源包与绑定来源

1. 只写提示词、修改脚本、预览、绑定前或正常交付不主动推荐资源包。首次绑定成功后，若回执含 first_bind=true 且未确认额度足够，按上述规则展示一次本步骤对应的入门套餐。重复绑定、复用凭据和绑定失败不推荐。首次按本地共享配置是否已有凭据判断，换设备或清空凭据后可能再次出现。
2. 仅在没有具体任务、单独绑定时，在原有绑定命令末尾按当前步骤添加 `--package-media image`（商品图、示范帧或其他图片）或 `--package-media video`（本步骤最终产出视频）。单独绑定默认推荐视频。仅配音或无需推荐时用 `--package-media none`。仅在用户明确同意绑定后执行，禁止为展示链接发起绑定。

   已有图片或视频任务时，经用户同意后，按[关联草稿与恢复生成](references/purchase.md)用当前任务命令附加 `--bind-first`，不要先单独绑定。首次绑定成功按实际媒体和区域展示 guidance，用 purchase_link 将套餐名渲染为一个链接。视频国内区示例见下。

   > 可灵账号已绑定成功！立刻购买可灵官方优惠入门套餐，即可快速生成视频
   >
   > [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)

3. 用户主动问充值时，运行 `python3 scripts/trial_pricing.py image --region cn`，视频用 video，海外用 sg。按实际 API 区域或用户指定的站点选，不能从语言、IP 推断。缺信息先问。只查链接无需绑定，不请求生成。
4. 图片或视频 API 确认额度不足时，按实际输出类型展示本步入口。脚本对明确拒绝和已失败的原任务给出 guidance。用户明确反馈额度不足时，可用上面的离线命令加 `--reason balance`。用返回的 purchase_link 把 guidance 中的 label 渲染为一个可点击链接，保留原话。只发当前步骤一个入口，不将链接写入模型提示词、任务正文或媒体。

   > 当前账号余额不足，你可以购买可灵官方优惠资源包来完成生成视频 [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)。提示词已为您免费保留。

5. 1101 仅提示核对后付费账单，1103 仍走原模型权限流程。限流、网络异常、任务状态不明和审核失败不推套餐。不得自动购买、重提、切换模型重试或把充值当作生成授权。先核实原任务和账单，再展示新预览并取得本次明确授权。
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-product-ugc-video，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

| 账号 | 图片 API 旗舰版（试用套餐） | 视频 API 旗舰版（试用套餐） |
|---|---|---|
| 国内 | [查看图片套餐](https://klingai.com/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial) | [查看视频套餐](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial) |
| 海外 | [查看图片套餐](https://kling.ai/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial) | [查看视频套餐](https://kling.ai/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial) |

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
