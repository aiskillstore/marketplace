---
name: kling-handdrawn-live-video
slug: kling-handdrawn-live-video
displayName: "手绘实拍融合短片生成工具｜手绘插画叠加、虚实互动、透视遮挡校验"
version: 2.2.0
license: Apache-2.0
description: >-
  将手绘线条、涂鸦或插画元素融入实拍人物、物体与空间，制作虚实互动的视频。支持基于有授权可读的原片进行视频编辑，也支持从照片生成融合关键帧，经用户确认后转成视频。围绕手绘元素的出现、接触、形变与离场设计动作，重点检查遮挡关系、接触阴影、透视和主体稳定性。适用于人物互动、产品展示与空间创意短片；生成前展示提示词、素材、参数和预计消耗，获批后再提交。
summary: "将手绘线条、涂鸦或插画融入实拍画面，支持原片编辑与融合关键帧转视频，重点呈现接触互动、遮挡关系和自然运动。"
metadata: {"tags": "skillstore", "version": "2.2.0", "distribution_channel": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 手绘实拍融合视频生成

将手绘线条、涂鸦或插画元素融入实拍画面，让它们与真实人物、物体或空间产生接触与互动，而不只是叠加在画面上。

支持两条制作路径：基于有授权可读的原片进行视频编辑；或从实拍照片出发，先生成融合关键帧，经用户确认后再转成视频。可按需结合手绘风格参考图，明确绘制元素的外观与入画方式。

围绕手绘元素的出现、接触、形变与离场设计连续动作，重点检查遮挡边缘、接触阴影、透视关系与实拍主体的稳定性，适用于人物互动、产品展示和空间创意短片。

生成前展示完整提示词、所用素材、画幅、时长、任务数与预计消耗，用户确认后再提交。交付时提供原片对照、选中的结果及修改范围，便于检查融合效果。

## 工作流程

1. 确认实拍主体、遮挡边缘和唯一接触点。把手绘元素的出现、接触、形变与离场写成一条动作线，例如粉笔线沿杯口滑落并投下轻微阴影。
2. 有授权可读的原片时，用 base_video 编辑并按需绑定一张手绘风格图。只有照片时先生成融合关键帧，确认后做图生视频。
3. 逐帧检查绘制元素的遮挡、阴影、透视、入画位置及主体稳定性。交付原片对照、选中的结果和修改范围。

具体的制作口径、表格或验收维度见[制作参考](references/workflow.md)。


## 可灵 B 端调用

从安装目录运行下列入口，文件名替换为本次项目的真实输入。每行是单项预览，按实际需求选择。

参考生图／改图

```bash
python3 scripts/studio.py image --reference live.png --reference drawing.png --prompt-file visual.txt --aspect-ratio 16:9 --state jobs/visual01.json
```

图生视频

```bash
python3 scripts/studio.py animate --first chosen.png --prompt-file motion.txt --duration 5 --state jobs/S01-video.json
```

视频编辑／动作参考

```bash
python3 scripts/studio.py edit --source-url "$SOURCE_VIDEO_URL" --ref image drawing.png --prompt-file edit.txt --duration 5 --state jobs/S01-edit.json
```

向用户展示预览中的完整提示词或配音逐字稿、所有素材、画幅或音色、时长、任务数与预计消耗。每项只在用户明确批准这一版后，给同一条命令追加 `--submit-approved <review_id>`。变更输入或参数后重新预览。实际生成、查单、下载和费用说明见[运行说明](references/runtime.md)。


## 每镜怎样选模型

选择这个 Skill 后，先按用户对本镜的要求判断。打开 Kling4.5 版不等于要求每一步都用 4.5。未指定视频模型时保留 `--model auto`，逐镜读取预览的 `model` 与 `model_selection.reason`。整片指定的模型持续有效，单镜指定仅覆盖该镜。

| 用户要求或本镜素材 | 执行方式 |
| --- | --- |
| “用 4”“用 4.0” | 指定 `--model 4`，即使有 4.5 权限也使用 4.0 |
| “用 3omni”“3 Omni”“可灵 3.0 全能” | 指定 `--model 3omni`，视频使用 3.0 Omni，不能改成普通 3.0 |
| 文生、首帧或首尾帧图生视频 | 当前账号和区域确认有该项权限时优先 4.5 Preview。无权限、未知或国际区用 4.0 |
| 中间帧、仅尾帧、720p、4K、指定动态范围、多素材参考或原片编辑 | 自动模式用 4.0，保留素材和规格 |
| 角色卡、表情卡、场景图、关键帧 | 固定用 Image 4.0。视频模型选择只作用于视频 |
| 480p 付费样片、转正或超过 30 秒的单段 | 仅 4.5 可用，不能替换成 4.0 正片或静默拆单 |

用户明确限定本镜用 4.5 才传 `--model 4.5`。权限未知先告知提交风险，已知无权限或规格不兼容时停止。指定任何模型后若不能满足，先给出可选方案，待用户选择并重新预览。不能付费探测、跨区调用或在失败后换模型重发。

每镜显式传入已定整数秒。4.5 为 3–45 秒，4.0 为 3–30 秒，3 Omni 为 3–15 秒。正片默认 1080p。4.5 默认 director，precision 需另有权限。先读[试拍与计费](references/pricing.md)和[授权、提交与查单](references/runtime.md)。展示完整提示词、素材及作用、模型与原因、画幅、清晰度、时长、任务数、计费类型、预计积分与报价依据。未核实则写明待核。每次付费都要单独确认。

## 样片与转正分开确认

文案、分镜或本地审片不触发付费。只有用户要求生成时才使用以下入口。首次绑定带任务、额度不足时优先按下方购买流程执行。不得同时开启普通提交与购买后自动提交。

先为本镜生成 480p 样片，查原单拿到可用样片并让用户观看。用户选中后，用新的任务路径为 1080p 转正单独报价和预览。两个步骤各有自己的授权，禁止沿用前一次授权。以下仅为预览与查单示例，每步按需单独执行。

```bash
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
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-handdrawn-live-video，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
