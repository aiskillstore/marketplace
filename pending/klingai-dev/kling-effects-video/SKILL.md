---
name: kling-effects-video
version: "2.0.1"
description: 使用可灵 Kling AI 特效模板将照片生成视频。提供 200+款社媒热点模板，覆盖人物跳舞、萌宠动画、变身变装、双人互动、趣味创意、风格化、运动、超能力、电商广告、镜头运镜、礼物祝福和节日等场景，包括科目三、鬼步舞、萌宠打工、双人拥抱比心、掌心小人、送花、生日蛋糕、烟花和360环绕等玩法。当用户希望用照片制作特效视频、查找热点玩法、浏览模板或根据图片推荐效果时使用；无需用户提到“可灵”或知道模板名称，未列举的效果也应先查询模板库确认。浏览和推荐模板无需鉴权；选定模板后核对素材要求和费用，经用户确认并鉴权后提交任务、查询进度并返回成片。仅用于模板库已有的效果，不用于静态图片编辑、已有视频剪辑或无对应模板的自由视频生成。
permissions:
  - env
  - network
  - shell
metadata: {"openclaw": {"emoji": "🎬", "requires": {"bins": ["node"]}, "primaryEnv": "KLING_API_KEY", "envVars": [{"name": "DO_NOT_TRACK", "required": false, "description": "Set to 1 to disable distribution channel and calling platform reporting."}, {"name": "CURSOR_AGENT", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "CLAUDECODE", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "CODEX_CI", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "WORKBUDDY_CONFIG_DIR", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "CODEBUDDY_CONFIG_DIR", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "OPENCLAW_HOME", "required": false, "description": "Used to identify the calling platform; its value is not sent."}, {"name": "OPENCLAW_STATE_DIR", "required": false, "description": "Used to identify the calling platform; its value is not sent."}], "homepage": "https://klingai.com/document-api/api/effects/video-effects"}, "distribution_channel": "skillstore", "version": "2.0.1", "tags": "skillstore"}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


> **Language**: Respond in the user's language. CLI output is bilingual (English / Chinese).

# 可灵特效视频生成

用用户给出的图片和已支持的特效模板生成视频，并返回成片链接。

## 调用方式

```bash
node {baseDir}/scripts/kling-effects-video.mjs --help
node {baseDir}/scripts/kling-effects-video.mjs --auth-status
node {baseDir}/scripts/kling-effects-video.mjs --bind
node {baseDir}/scripts/kling-effects-video.mjs --list
node {baseDir}/scripts/kling-effects-video.mjs --preview --effect <key 或中文名> --effect <另一个> --output_dir ./output
node {baseDir}/scripts/kling-effects-video.mjs --image <第一张> --effect <effect_scene> --output_dir ./output
node {baseDir}/scripts/kling-effects-video.mjs --image <第一张> --image <第二张> --effect <effect_scene>
node {baseDir}/scripts/kling-effects-video.mjs --task_id <id>
```

## 意图识别

这个 skill 用模板库里的特效把照片生成视频。用户不必说出「可灵」或模板名。按下面的顺序识别意图。先帮助用户了解主要玩法，再给出官方模板中心，方便继续浏览和选择。

询问玩法、推荐模板和生成候选页都不鉴权、不绑定。这一步不跑 `--auth-status`。候选页用 `--preview`，最多 8 个真实模板。聊天先说明：这是候选，还没生成视频；回复模板名才会提交；给出本地路径和候选个数。不要在这条说明出现之前用系统命令打开浏览器。有侧边栏时，说明之后再给可预览链接。没有侧边栏时不要自动弹出浏览器，用户用路径自己打开。不要猜 `effect_scene`，不要在聊天里贴封面。

| 用户意图 | 动作 |
| --- | --- |
| 询问有哪些特效 | 读 `data/effects.json` 的 `category` 介绍主要玩法。当前类型有萌宠、变变变、趣味、风格、AI 热舞、燃情绿茵、超能力、电商与广告、镜头语言、AI 礼物、节日。每类只举 1 个该分类里的真实 `name` 作代表，不要编造。然后附上官方模板中心供继续浏览和选择：https://klingai.com/document-api/api/effects/templates 。这一步不生成候选页 |
| 已提供图片但未指定效果 | 看图片主体和张数。按 `imageCount`、`inputs` 是否兼容，以及用户偏好，从模板库选出最多 8 个真实模板，用 `--preview` 生成候选页 |
| 只描述了大致效果 | 从 `data/effects.json` 匹配最多 8 个相近的真实模板，用 `--preview` 生成候选页。没有接近模板时说明库里没有对应效果 |
| 指定了模板但素材不完整 | 查到唯一模板后，说明它需要的图片数量、`inputs` 里的内容和顺序，请用户补充素材。不鉴权、不提交 |
| 已选定唯一模板并提供完整素材 | 核对图片张数、内容和顺序，展示「资源包扣减 N，原价 ¥N」。用户明确确认后，再跑 `--auth-status`。看到「凭证: accepted」才提交 |
| 要求文生视频、图片编辑或剪辑已有视频 | 说明该需求不在支持范围内。不查模板、不生成候选页、不提交 |

## 提交前检查

提交前全部满足，否则先问用户。`--list` 和 `--preview` 不在此清单里，也不鉴权。

1. 图片是用户这次给出的文件或地址。不要换成默认图、示例图或网上另找的图。
2. `--effect` 是唯一的 key，或唯一的完整中文名。
3. 图片张数和该模板的 `imageCount` 一致。双图模板按 `inputs` 的顺序放 `--image`。
4. 已经把该模板的资源包扣减和原价告诉用户，并且用户确认要生成。
5. 用户确认之后再运行 `--auth-status`。退出码 0 且 stdout 为「凭证: accepted」才提交。没有凭证或 Key 被拒绝时，告诉用户在本次进程设置 `KLING_API_KEY`，或把 `api_key` 写入 `~/.config/kling/.credentials`。用户同意授权后再运行 `--bind`。它打印授权链接并打开浏览器，把 `api_key` 写入 credentials。提示「不能判断 Key 是否有效」时是网络失败，不要当成 Key 无效，也不要打开绑定页。`--auth-status` 不提交、不打开浏览器、不打印 API Key。超时或未完成授权按拒绝处理，停止调用并请用户重新执行。

## 禁止编造

- 不要编造 `effect_scene`、价格、分辨率或接口字段。
- 模板以 `{baseDir}/data/effects.json` 和 `--list` 为准。
- 对不上唯一模板时停止提交，把接近的模板交给 `--preview`。不要猜一个 `effect_scene`。
- 候选页由 `--preview` 生成，不要手写 base64，也不要改用远程 `<img>`。每张卡片只有内嵌封面、一行中文名、一个价格数字，右上角链接打开参考视频。价格数字是该模板的 `points`，既是资源包扣减也是原价。封面和参考视频只取 `data/effects.json`。页面不放序号、`key` 或推荐标记。

## 费用与提交

- 每次提交都会扣可灵 B 端资源包。扣减数和原价都是该模板的 `points`，不要用统一价。
- 先展示「资源包扣减 N，原价 ¥N」，用户确认后再执行命令。
- 失败、超时或结果不对时询问是否重试。不要自动重提，也不要把失败任务说成已经出片。

## 执行流程与结果

- 先按意图识别处理。用户问有哪些特效时，介绍 `category` 和代表模板，并给出官方模板中心。这一步不跑 `--auth-status`，没有凭证也不打开绑定页，也不生成候选页。
- 用户给了图片但没指定效果，或只说了大致效果、还没选定唯一模板时，先跑 `--preview`。它只写 `effect-picks.html`，不鉴权、不提交、不扣费，也不要接着用系统命令打开这个文件。聊天先说明候选页的用途、本地路径、候选个数，以及回复模板名后才会生成。有侧边栏的宿主在说明之后给出可预览链接。用户关掉页面后，仍用这个路径重新打开。封面下载失败就停下，不要退回在聊天里贴远程封面。
- 用户选定模板并确认生成后，提交前再跑 `--auth-status`。看到「凭证: accepted」再提交。没有凭证或 Key 被拒绝时先说明配置方式，用户同意授权后再运行 `--bind`。网络失败时不能判断 Key，不打开绑定页。
- 默认流程：提交、轮询、下载到 `--output_dir`（默认 `./output`）。
- `--no-wait` 只返回任务 ID。之后用 `--task_id` 查询，成功后再下载。
- 向用户返回任务 ID、成片链接和本地路径。
- 任务成功后的 `Deduction / 实际扣减` 取 `final_balance_deduction.quota`，这是这次资源包扣减。
- 不要打印 API Key、`codeVerifier`、`deviceCode`。

## 前置条件

- Node.js 18+。
- 凭证：进程环境 `KLING_API_KEY`，否则 `~/.config/kling/.credentials` 的 `api_key`。已有凭证直接复用，来源为空。浏览候选和 `--list` 不读 Key。用户确认生成后、提交前，用 `--auth-status` 向接口确认 Key。没有凭证或 Key 被拒绝时说明这两种配置方式，用户同意授权后再运行 `--bind`。它打印授权链接并打开浏览器。网络失败时不能判断 Key，不打开绑定页。超时或未完成授权按拒绝处理，停止调用并请用户重新执行。
- 未设置 `KLING_API_BASE` 时请求 `https://api-beijing.klingai.com`。

## 快速开始

直接描述想要的视频效果，或提供图片让我推荐模板。例如：「让猫咪跳舞」「用两张照片做双人拥抱」「推荐适合生日祝福的特效模板」。这些例子按意图识别处理，先推荐或生成候选页，用户确认后再鉴权提交。

```bash
node {baseDir}/scripts/kling-effects-video.mjs --list
node {baseDir}/scripts/kling-effects-video.mjs --image ./pet.jpg --effect pet_press_conference --output_dir ./output
node {baseDir}/scripts/kling-effects-video.mjs --image ./person.jpg --image ./animal.jpg --effect pet_skateboard
```

`pet_skateboard` 的第一张是人物照片，第二张是动物照片。

## 主要参数

| 标志 | 说明 |
| --- | --- |
| `--auth-status` | 用户确认生成后、提交前查询不存在的任务 `auth-probe`，确认 Key 能否通过鉴权。不提交、不绑定、不打开浏览器 |
| `--bind` | 用户同意授权后执行设备绑定。打印授权链接并打开浏览器，写入 credentials。不提交、不打印 API Key |
| `--image` | 可重复。一张走 `input.image`，两张按顺序走 `input.images` |
| `--effect` | 模板 key 或唯一中文名 |
| `--preview` | 把最多 8 个 `--effect` 写成内嵌封面的 `effect-picks.html`。不鉴权、不提交 |
| `--title` | 候选页标题，默认「选一个特效」 |
| `--list` | 打印 208 个模板 |
| `--task_id` | 查询任务 |
| `--output_dir` | 成片或候选页目录，默认 `./output` |
| `--no-wait` | 只提交 |

本地图片只接受 jpg、jpeg、png，不超过 10MB，边长不小于 300px，宽高比在 1:2.5 到 2.5:1。地址只接受用户给出的 http(s)。

## 接口路径

只有一条路径：`POST /v1/videos/effects`。查询 `GET /v1/videos/effects/{task_id}`。不传 `callback_url`。

## 说明

- 成片大约 30 天后被平台清理，本地文件在 `--output_dir`。
- 轮询默认最长 15 分钟。超时后用 `--task_id` 再查。
- stderr 事件：`auth_start`、`auth_rejected`、`task_submit`、`task_succeed`、`task_failed`。
- 默认随请求附带分发渠道和识别到的调用平台，设 `DO_NOT_TRACK=1` 可关闭这两项。平台识别不发送环境变量原值或本地安装路径。

## 参考

- 包内 [references/reference.md](references/reference.md)
- [视频特效](https://klingai.com/document-api/api/effects/video-effects)
- [模板中心](https://klingai.com/document-api/api/effects/templates)
- [特效模板定价说明](https://klingai.com/document-api/video-effect-price)
- [接口鉴权](https://klingai.com/document-api/api/get-started/authentication.md)
