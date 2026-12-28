---
name: kling-product-video-script-gen
slug: kling-product-video-script-gen
displayName: "带货视频脚本与商品分镜｜可灵4.5"
version: 2.3.0
license: "Apache-2.0"
description: "可灵4.5抢先体验！！！给一张商品图和一个真实卖点，写出 15 秒、30 秒或 45 秒的带货视频脚本。15 秒突出一个卖点，30 秒演示怎么用，45 秒讲完整的使用体验。比如拍折叠伞，先看通勤包里还剩多少空间，再拍收伞、装包、拉上拉链和单手取伞。可选三种开场，导出商品分镜表和口播字幕。缺少依据的卖点会标出来，还能用可灵4.5 试拍或生成单段 45 秒视频。"
metadata: {"tags": "skillstore", "version": "2.3.0", "distribution_channel": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
tags: ["商品带货脚本", "带货脚本", "口播文案", "短视频脚本", "商品分镜", "产品演示", "可灵4.5"]
summary: "给一张商品图和一个真实卖点，写出 15 秒、30 秒或 45 秒的带货视频脚本。"
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。

# 带货视频脚本与商品分镜｜可灵4.5

## 先给可编辑方案

先写提问、演示、场景三个开场。按 15 秒快剪、30 秒演示、45 秒完整体验分别安排口播和停顿，输出逐镜字幕草稿。每条卖点关联实拍或规格来源，缺少来源的卖点列为待核，不得用于口播承诺。短节拍并入邻镜。

按用户素材填好 [项目表模板](references/plan.json)，把样例替换为真实内容，保存为项目中的 plan.json。不得把示例当作用户事实。用户只想要文字时直接交付文字。需要时间轴或表格时运行以下本地命令，文件路径换成本次项目路径。

```bash
python3 scripts/plan.py plan.json output-v1
python3 scripts/plan.py plan-45.json output-45 --seconds 45
```

默认保留原秒数，按需添加 `--seconds 15`、`--seconds 30` 或 `--seconds 45`，让分镜表和字幕共用同一时间轴。优先使用 [15 秒快剪](references/plan.json)、[30 秒演示](references/plan-30.json) 或 [45 秒完整体验](references/plan-45.json) 对应的模板改稿。参数只调整时间分配，不会自动增加口播。45 秒版要写出使用场景、演示过程和结果验证。请将示例依据替换成真实资料，未核实的标为待核。

输出 plan.csv 和 checks.json。检查 15 秒、30 秒和 45 秒三档的分配，并按所选时长输出有依据的口播字幕 timeline.srt。 修改单镜可加 `--changed S02`，标明需复看的相邻项。使用新输出目录，避免覆盖已有方案。每行秒数只用于剪辑安排。相邻短动作可以写进同一镜。文字方案不触发绑定或付费。

## 原有制作流程

从商品资料提炼真实卖点、目标人群和购买阻力，写成逐镜销售脚本，可试拍指定镜头。

## 交付流程

从包装、详情、用户资料中建立“事实—痛点—证据”。对功效、销量、价格等具体数字保留出处，缺证据的内容改成可拍的体验演示。

输出镜号、时长、画面动作、机位、对白、字幕、卖点证据和素材缺口。按渠道选择开头钩子，后段安排演示与行动引导，核对逐镜时长之和。

客户点选试拍时沿用镜号和原句，明确实拍商品参考及外观保持项，交付脚本版本与该镜预览。

[业务方法与示例](references/workflow.md)


## 可灵生成入口

从商品图生成试拍首帧（image）或做 animate；无外观绑定要求时可 text-video。

以下命令只准备预览。将示例素材替换为本次输入，并为每个生成任务保留独立记录。

```bash
python3 scripts/studio.py image --prompt-file prompt.txt --aspect-ratio 16:9 --state work/image-01.json
python3 scripts/studio.py text-video --prompt-file prompt.txt --model 4.5 --duration 45 --aspect-ratio 9:16 --state work/text-video-45.json
python3 scripts/studio.py animate --prompt-file prompt.txt --first frame.png --duration 5 --state work/animate-01.json
```

把预览的完整提示词或逐字稿、参考素材、任务数、画幅或时长和预计消耗展示给用户。取得对本次预览的明确同意后，在同一命令后追加 `--submit-approved REVIEW_ID`。单独使用 `--dry-run` 可离线检查。账号绑定、查单、取消和下载见[执行说明](references/runtime.md)。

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
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-product-video-script-gen，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
