---
name: kling-3d-animation-short-kling45
slug: kling-3d-animation-short-kling45
displayName: 可灵4.5 3D 动画短片｜角色一致性与动画分镜
version: 2.3.2
license: Apache-2.0
description: "可灵4.5抢先体验！！！把一句故事或一张角色图做成 3D动画短片。先用三视图和表情卡确定造型，再把动作、对白和运镜写进动画分镜。根据每镜开头和结尾的角色记录，逐项核对发型、服装、道具和动作方向。比如上一镜右手举着钥匙，下一镜却换到左手，就会标出需要复查的镜号。可先试拍一镜，确认表演和衔接后再制作高清正片。"
summary: "按角色记录比对相邻镜头的造型、持物、姿态和运动方向。"
metadata: {"tags": "skillstore", "version": "2.3.2", "distribution_channel": "skillstore", "openclaw": {"requires": {"bins": ["python3"]}}}
tags: ["3D 动画短片", "3D动画短片", "角色一致性", "动画分镜", "角色三视图", "动画短片", "可灵4.5"]
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 可灵4.5 3D 动画短片｜角色一致性与动画分镜

## 快速开始

根据实际可见的首尾画面或已确认的镜头表逐人记录状态，输出差异和缺失项。不要把脚本对镜头记录的比对说成自动看过成片。

shots 按播放顺序排列。characters 中用稳定的 name 区分角色。start 和 end 逐项记录脸部基准、发型、服装、道具、持物手、姿势与方向。无道具写“无”，看不清留空。用 cut_reason 和 change_reason 按字段写明有意变化。先查前后镜，再标出需改镜号，用户决定返修范围。

需要上述功能时，按[输入示例](examples/brief.json)将本次信息写入项目副本，示例仅用于演示。运行 `python3 scripts/quickstart.py job/brief.json --out job/plan.json`，已有文件改用新版本名。把结果整理为用户可读的表格或分镜，明确待补项和可选下一步。用户只要文字时到此结束。草稿不代表用户已选定素材或授权扣费；绑定、核价和逐项确认仍按下文执行。

## 制作流程

可从故事、剧本、角色图、已批准的镜头表或现成首帧开始。只要故事、分镜、逐秒表演设计或提示词时，直接交付文字，不绑定、不上传、不计费。已有可用资产不重复生成。

## 按镜制作

1. **定故事和镜长。** 明确主角目标、阻碍与结尾回收，沿用用户原稿。按[制作参考](references/workflow.md)交付六列镜头表，固定镜号并标出上一镜的终态、下一镜的起态。按每次请求限制规划，不能用单段上限代替整片时长。
2. **定造型和机位。** 若需新图，角色三视图、表情、无人场景及单镜关键帧分别用可灵 Image 4.0 预览，逐项批准。多视图和场景图先用于生成单幅首帧，不把拼版设定图直接当视频首帧。已有合格首帧可跳过生图。
3. **选一路试拍。** 有角色连续性要求时优先用首帧图生；需要落到下一镜指定姿势时加尾帧。仅有尾帧时按尾帧处理。需要多张造型图或动作视频直接约束动画时选 `reference`，只改现有视频的局部内容时选 `edit`。不依赖固定造型的空镜或创意试拍可用文生。不要同时提交两个方案。
4. **审样片或直出。** 可按需先选一个动作难度高的镜头做 480p 付费样片，或直接生成 1080p。对照参考检查剪影、关节、表情、光位、视线、道具和出入画。满意且无修改才走转正；改动作、素材、画幅或时长需另做新版本。每次生成与转正均需单独明确批准。
5. **按镜交付。** 镜头表之外维护一份生成记录，按镜号、版本、模型、阶段、任务记录、输出文件、转正期限、计费秒数和验收意见关联。相邻镜依赖实际尾态时先等上一镜完成。返修仅替换选中镜头，检查前后衔接。没有真实剪辑和导出能力时交付分镜、实际生成的关键帧与片段，注明未合成；不承诺独立配音、配乐或精准口型。

## 每镜怎样选模型

选择这个 Skill 后，先按用户对本镜的要求判断。打开 Kling4.5 版不等于要求每一步都用 4.5。未指定视频模型时保留 `--model auto`，逐镜读取预览的 `model` 与 `model_selection.reason`。整片指定的模型持续有效，单镜指定仅覆盖该镜。

| 用户要求或本镜素材 | 执行方式 |
| --- | --- |
| “用 4”“用 4.0” | 指定 `--model 4`，即使有 4.5 权限也使用 4.0 |
| “用 3omni”“3 Omni”“可灵 3.0 全能” | 指定 `--model 3omni`，视频使用 3.0 Omni，不能改成普通 3.0 |
| 文生、首帧或首尾帧图生视频 | 北京区确认有该项权限时优先 4.5 Preview。无权限、未知或国际区用 4.0 |
| 中间帧、仅尾帧、720p、4K、指定动态范围、多素材参考或原片编辑 | 自动模式用 4.0，保留素材和规格 |
| 角色卡、表情卡、场景图、关键帧 | 固定用 Image 4.0。视频模型选择只作用于视频 |
| 480p 付费样片、转正或超过 30 秒的单段 | 仅 4.5 可用，不能替换成 4.0 正片或静默拆单 |

用户明确限定本镜用 4.5 才传 `--model 4.5`。权限未知先告知提交风险，已知无权限或规格不兼容时停止。指定任何模型后若不能满足，先给出可选方案，待用户选择并重新预览。不能付费探测、跨区调用或在失败后换模型重发。

每镜显式传入已定整数秒。4.5 为 3–45 秒，4.0 为 3–30 秒，3 Omni 为 3–15 秒。正片默认 1080p。4.5 默认 director，precision 需另有权限。先读[试拍与计费](references/pricing.md)和[授权、提交与查单](references/runtime.md)。展示完整提示词、素材及作用、模型与原因、画幅、清晰度、时长、任务数、计费类型、预计积分与报价依据。未核实则写明待核。每次付费都要单独确认。

## 操作示例

从用户项目目录运行，`$STUDIO` 代表本包 `scripts/studio.py` 的绝对路径。每行生成命令仅建立一项本地预览；替换成真实素材，不整段执行。下列 4.5 示例仅用于用户明确选择该模型时。

```bash
# 角色、场景 → 单镜首帧；文生图时省略参考图
python3 "$STUDIO" image --reference hero.png --reference room.png --prompt-file keyframe.txt --aspect-ratio 16:9 --state jobs/S01-key-v1.json
# 普通图生，按权限预览选型；指定旧版可加 --model 4.0
python3 "$STUDIO" animate --first S01.png --prompt-file motion.txt --duration 5 --state jobs/S01-direct-v1.json
# 用户说“这个镜头用 3 Omni”，保留角色外观，按单镜预览
python3 "$STUDIO" animate --model 3omni --first S01.png --prompt-file motion.txt --duration 5 --state jobs/S01-omni-v1.json
# 角色与场景直接作为参考，自动选 4.0。明确指定 3 Omni 时加 --model 3omni
python3 "$STUDIO" reference --ref image hero.png --ref image room.png --prompt-file ref-motion.txt --duration 6 --state jobs/S01-ref-v1.json
# 4.5 首尾帧样片；单首帧时省略 --last 及其路径
python3 "$STUDIO" animate --model 4.5 --first S01.png --last S01-end.png --prompt-file motion.txt --duration 5 --resolution 480p --state jobs/S01-draft-v1.json
# 仅在该样片已获批、已提交后查单取回
python3 "$STUDIO" collect --state jobs/S01-draft-v1.json --wait 60 --output S01-draft-v1.mp4
# 选定样片后另建正片预览；不得用原任务号充当产物 ID
python3 "$STUDIO" draft-to-video --draft-state jobs/S01-draft-v1.json --state jobs/S01-final-v1.json
# 独立空镜：4.5 文生直出预览
python3 "$STUDIO" text-video --model 4.5 --prompt-file rain.txt --duration 6 --aspect-ratio 16:9 --resolution 1080p --state jobs/S02-direct-v1.json
```

只有用户明确批准某项当前预览，才在该项原命令追加 `--submit-approved <review_id>` 提交一次。首次绑定后须按当前账号重新预览并取得新确认。变更模型、素材、参数、报价或账号、确认超过 15 分钟，须重新预览确认。结果不明先 `collect` 查原单，不换文件名重发。样片成功后 14 天内可转正，以查询返回的截止时间为准，转正前核实同一账号及原产物。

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
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-3d-animation-short-kling45，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
