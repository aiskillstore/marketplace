---
name: kling-editable-storyboard
slug: kling-editable-storyboard
displayName: 可灵4.5可编辑故事板｜AI分镜生成与分镜脚本
description: "可灵4.5抢先体验！！！把短剧、漫剧或广告脚本按场景、动作和对白自动拆成第一版故事板，逐镜列出画面、台词、运镜和时长。用 HTML 或 Excel 审稿，随时增删镜头、调整顺序。导回修改后的 Excel，就能看到哪些镜头要重做，哪些可以沿用原来的首帧。比如只改一句对白，就保留画面，选中那一镜重新试拍。定稿后可导出分镜表和关键帧。"
version: 2.2.2
summary: "自动拆镜，导入 Excel 修改后按镜号选择返修。"
metadata: {"tags": "skillstore", "display_name": "可灵4.5可编辑故事板｜AI分镜生成与分镜脚本", "distribution_channel": "skillstore", "version": "2.2.2"}
tags: ["可编辑故事板", "AI分镜生成", "分镜脚本", "剧本分镜", "分镜表", "关键帧", "可灵4.5"]
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 可灵4.5可编辑故事板｜AI分镜生成与分镜脚本

## 快速开始

长剧本先按场分段。对场景行、动作句和引号内的对白自动生成可改镜头表，再按反应和信息变化细拆。Excel 导回后展示需要更新的镜号，用户点选哪镜才返修哪镜。

script 为剧本文本，场景行单列并以“场景：”开头。输出直接作为 --project job/plan.json。review --format excel 导出后，用 apply-sheet 导回。regeneration_candidates 列出变化镜及预检参数，音效或对白改动只列视频。按选择使用 kling.py 的 --dry-run 步骤，先验收新首帧，再重新确认故事板并预览指定镜。被删除的镜头不生成。仅调序要人工核对相邻衔接。片段涉及多镜时先说明范围。

需要上述功能时，按[输入示例](examples/brief.json)将本次信息写入项目副本，示例仅用于演示。运行 `python3 scripts/quickstart.py job/brief.json --out job/plan.json`，已有文件改用新版本名。把结果整理为用户可读的表格或分镜，明确待补项和可选下一步。用户只要文字时到此结束。草稿不代表用户已选定素材或授权扣费；绑定、核价和逐项确认仍按下文执行。

## 制作流程

生成前先遵循文末的模型预检与确认规则；所有正式提交均须确认实际模型，不能直接照抄示例中的确认模型。

按用户选定的方式交付审稿材料。最终交付 `storyboard.xlsx`，含图文故事板和确认后的“视频生成清单”，另附已有关键帧的独立 PNG。

## 从剧本到确认

1. 读完整剧本，限定本轮制作的场、集或广告。保留剧情、关键动作、原台词、商品事实与用户给定的时长和画幅。只有大纲时，用其原句作为出处，新增对白标为拟写。按观众获得新信息、看到反应或空间发生变化来切镜。
2. 按[字段约定](references/shot-table.md)和[五镜项目](examples/storyboard.json)在独立项目目录建立 JSON。每镜写明镜号、原句、叙事目的、画面与表演、景别与机位、运镜、对白与声音、预计时长。总时长与原文覆盖逐段核对。首次交付前，按下方「选择审稿方式」处理，再交付完整镜头表或 HTML 编辑页。
3. 参考[短剧与广告拆镜示例](references/shot-design.md)选择 1–4 镜，用 keyframe_reason 写明原因。用户点名优先；按其要求可补其余镜。优先复用已确认的图。检查真实画面后，在用户选定的审稿载体中按镜号展示。文字评审阶段展示全量镜头及文字字段。说明将生成哪些镜头并沿用用户已给的生成授权。
4. 导演改镜时先定位稳定镜号，再将导演意图翻译成画面、机位、表演或声音的明确变化。先收回已修改的 Excel 或网页导出的 JSON，再更新当前审稿文件。改画面只更新相关帧；仅改音效沿用原帧。检查与相邻镜头的视线、方向、动作及道具，有冲突就在该镜 continuity_note 写明涉及的镜号和原因。对已复用但构图过时的首帧，清除旧路径再补图。直接改 JSON 时，有旧任务的受影响镜头要递增 image_take 或 video_take，旧回执仍可续查。
5. 按[可灵交接规则](references/kling-handoff.md)填写相邻镜头的 clip_id。导演明确确认当前故事板后执行 approve、重新导出工作簿。第二张表包含片段编号、组成镜号、片内起止时刻、合计秒数、引用素材和逐段视频提示词。后来改动应再确认。只在用户要求生成视频时提交指定片段。

## 选择审稿方式

在拆镜完成、首轮审稿文件交付前执行一次。先读取用户在本项目中明确指定的方式，例如“先给我 Excel 看”或“我想在网页里改”。有明确选择时，直接按该选择出稿。仅提到“最终交 Excel”描述的是定稿格式，还需确定审稿方式。

用户尚未指定时，运行 `review`。若返回 `awaiting_review_format`，在对话中展示下面两个选项，等待回答后再生成首轮审稿文件。宿主支持选项按钮时显示按钮，普通对话接受名称或序号。

> 镜头已拆好。你想用哪种方式审稿？
> 1. **Excel 表格**，逐行改镜头、台词和时长。
> 2. **HTML 网页**，在浏览器里看图、改镜头。

按用户的回答运行 `review --format excel` 或 `review --format html`。若用户明确委托 Agent 选择，可选 Excel 并说明。项目在同目录的 `<项目名>.review.json` 记住选择，后续出图、改镜后直接运行 `review` 更新相应审稿文件。切换方式前先收回最新修改。选择审稿方式只决定首稿如何查看；定稿以用户对镜头内容的确认为准。

- **Excel 审稿**：提供工作簿。收到修改版后用 `apply-sheet` 导入，再更新审稿文件。
- **HTML 审稿**：提供本地编辑页。有本地图片时连同引用的相对路径素材一起交付。网页编辑后请用户点击“导出项目 JSON”，将导出文件交回 Agent 更新项目。继续用 HTML 审稿，待用户确认当前内容后导出最终 Excel。

## 本地命令

以下命令从 Skill 根目录运行，将示例路径替换为本次项目路径。Excel 功能需要 Python 3.9+、openpyxl 和 Pillow。宿主缺少时先在项目虚拟环境运行 `python3 -m pip install -r scripts/requirements.txt`。
  
```bash
python3 scripts/kling.py plan --project job/storyboard.json
python3 scripts/kling.py review --project job/storyboard.json
# 用户选 Excel 时
python3 scripts/kling.py review --project job/storyboard.json --format excel
# 用户选 HTML 时
python3 scripts/kling.py review --project job/storyboard.json --format html
# 收到用户改过的 Excel 时
python3 scripts/kling.py apply-sheet --project job/storyboard.json --sheet job/director-edit.xlsx
```

两种方式均支持逐镜编辑、增删和调序。刷新审稿文件会替换上一次导出的同名文件，先收回导演的修改。

```bash
python3 scripts/kling.py image --project job/storyboard.json --item S04 --dry-run
python3 scripts/kling.py image --project job/storyboard.json --item S04 --confirmed-model kling-4.0
python3 scripts/kling.py collect --project job/storyboard.json --item S04 --kind image --wait 60
python3 scripts/kling.py review --project job/storyboard.json
# 当前故事板经用户确认后
python3 scripts/kling.py approve --project job/storyboard.json
python3 scripts/kling.py workbook --project job/storyboard.json
# 仅当用户要生成 C02，且本段首帧已核对
python3 scripts/kling.py video --project job/storyboard.json --item C02 --dry-run
python3 scripts/kling.py video --project job/storyboard.json --item C02 --model auto --confirmed-model kling-4.0
python3 scripts/kling.py collect --project job/storyboard.json --item C02 --kind video --wait 60
```

交付时核对工作簿中的镜头数量、时长、关键帧与镜号，以及确认后的片段覆盖。提供本版导出结果中列出的 PNG。跨设备续做应连同项目 JSON、使用的 inputs/、media/、jobs/ 一并移动。

## 账号与任务

生图和生视频使用当前用户的可灵 B 端账号。先说明本次要生成的编号、规格和预计任务数，沿用用户已明确授权的范围。只有实际提交需要有效凭证。运行 `python3 scripts/kling.py --auth-status` 检查当前区域，按顺序读取进程的 `KLING_API_KEY`、共享文件 `~/.config/kling/.credentials` 中的 `[default] api_key`。已通过三视图或特效 Skill 绑定的同一账号可以复用。默认区域为 `cn`，新加坡用 `KLING_REGION=sg`；支持对应官方 `KLING_API_BASE`。设置了 `KLING_STORAGE_ROOT` 时，在同一用户的各 Skill 间使用相同目录。多租户服务按用户隔离。

- `accepted` 可执行已获授权的生成。
- `missing` 或 `rejected` 时，用户同意后运行 `python3 scripts/kling.py --bind`。在浏览器完成官方设备授权，保留等待进程，成功后再次检查。环境变量优先，失效的环境密钥需先更新或清除。拒绝、取消或超时就停下该分支。
- `unknown` 时检查区域或网络，再查同一凭证。不会自动发起绑定或付费重试。

本地运行需要 Python 3.9+。首次浏览器绑定额外需要 Node.js 18+。API 密钥只保存在宿主进程或当前用户的私有凭证文件。项目 JSON、HTML、任务回执和聊天都不存放密钥。

每个项目使用独立目录。项目内的素材路径相对项目 JSON 所在目录，也支持可灵可访问的 HTTPS 素材。生成一项前可加 `--dry-run` 检查请求、素材类型与参数。相同编号、媒体类型和版本复用同一提交记录。获得任务号后继续 `collect`，按任务原区域查询。提交回执不明时先核对控制台并回填原任务号。查询和下载失败时续查原任务，已终止失败或验收确需重生成时，在用户同意对应费用后使用新版本。

本发行包以 skillstore 标记下载渠道。调用可灵接口时，可识别的运行宿主单独记录；设置 DO_NOT_TRACK=1 可关闭这两项标记。

## 视频选型与生成确认

生图保持 Image 4.0，试镜或故事板视频新增 Kling 4.5 Preview。视频默认 auto：能力、区域、权限不满足时于提交前选 4.0；显式选 4.5 不静默降级。先 --dry-run 查看实际模型、规格和任务数量，用户确认后用匹配的 --confirmed-model 提交；下文旧例中的 kling-4.0 仅演示确认参数，实际须与预检一致。4.5 视频 3–45 整秒，4.0 视频 3–30 整秒，不自动截短或拆镜。付费提交后无论超时、回执未知或下载失败均先核对原任务，不换模型重发。完整规则、权限依据和使用示例见 [模型兼容与计费保护](references/model-policy.md)。

## 购买资源包与绑定来源

1. 只写提示词、修改脚本、预览、绑定前或正常交付不主动推荐资源包。首次绑定成功后，若回执含 first_bind=true 且未确认额度足够，按上述规则展示一次本步骤对应的入门套餐。重复绑定、复用凭据和绑定失败不推荐。首次按本地共享配置是否已有凭据判断，换设备或清空凭据后可能再次出现。
2. 仅在没有具体任务、单独绑定时，在原有绑定命令末尾按当前步骤添加 `--package-media image`（定妆、三视图、故事板、关键帧、生图）或 `--package-media video`（文生视频、图生视频、试镜、剪辑生成、转正）。单独绑定默认推荐图片。仅配音或无需推荐时用 `--package-media none`。仅在用户明确同意绑定后执行，禁止为展示链接发起绑定。

   已有图片或视频任务时，经用户同意后，按[关联草稿与恢复生成](references/purchase.md)用当前任务命令附加 `--bind-first`，不要先单独绑定。首次绑定成功按实际媒体和区域展示 guidance，用 purchase_link 将套餐名渲染为一个链接。视频国内区示例见下。

   > 可灵账号已绑定成功！立刻购买可灵官方优惠入门套餐，即可快速生成视频
   >
   > [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)

3. 用户主动问充值时，运行 `python3 scripts/trial_pricing.py image --region cn`，视频用 video，海外用 sg。按实际 API 区域或用户指定的站点选，不能从语言、IP 推断。缺信息先问。只查链接无需绑定，不请求生成。
4. 图片或视频 API 确认额度不足时，按实际输出类型展示本步入口。脚本对明确拒绝和已失败的原任务给出 guidance。用户明确反馈额度不足时，可用上面的离线命令加 `--reason balance`。用返回的 purchase_link 把 guidance 中的 label 渲染为一个可点击链接，保留原话。只发当前步骤一个入口，不将链接写入模型提示词、任务正文或媒体。

   > 当前账号余额不足，你可以购买可灵官方优惠资源包来完成生成视频 [查看视频 API 旗舰版（试用套餐）](https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial)。提示词已为您免费保留。

5. 1101 仅提示核对后付费账单，1103 仍走原模型权限流程。限流、网络异常、任务状态不明和审核失败不推套餐。不得自动购买、重提、切换模型重试或把充值当作生成授权。先核实原任务和账单，再展示新预览并取得本次明确授权。
6. 绑定前说明凭据保存方式、共享范围和请求内容。官方绑定初始化请求的 skillId 为 kling-editable-storyboard，skillVersion 为当前包版本。请求头 User-Agent 带包名和版本，默认附带 skillstore 渠道和识别出的宿主。KLING_REPORT_SOURCE=1 时额外在初始化请求体附带渠道和宿主，DO_NOT_TRACK=1 优先关闭可选来源字段，保留绑定所需的名称和版本。复用已有凭据时不补发绑定事件。

## 首次绑定和额度不足后的购买与生成

1. 读取最后一行 JSON，包括明确额度不足的退出码 1。首次绑定成功、图片或视频额度不足时按实际区域主动推荐一次对应套餐，保留草稿。仅咨询时按需给链接。没有任务只提醒到账，不发起生成。
2. 收到 next_action=watch-balance 且有可恢复任务时，先按[购买后自动生成](references/after-purchase.md)核验原单、账号和费用，运行 offer，展示素材、完整提示词、实际模型、规格、数量、预计总积分及依据。说明用户自行在官网购买资源包，生成会消耗相应额度。提供“购买后自动生成（推荐）”“仅购买资源包”“暂不生成”，不默认勾选。
3. 只有用户在购买前明确授权本次扣费生成，才能执行 authorize 。授权有效 24 小时，前 10 分钟每 20 秒查询一次。发现匹配的新资源包后，复核报价、余量及原任务，全部一致才执行一次 finish，无需再次确认。用户叫停或改稿立即 cancel。关闭对话暂停轮询，保留原授权。绝不代购、续费、跨任务沿用或自动重试。
4. 用户明确要求在新对话继续原任务时，按[跨对话恢复](references/after-purchase.md)先运行 pending，在原项目匹配任务后 recover，再 check。多项先让用户选定。超过前 10 分钟仅按需查一次，授权不续期。无关对话和新任务不触发。
5. 仅购买、不授权或不具备自动条件时，按[手动恢复](references/purchase.md)只读查包，展示到账提示和统计延迟。生成须核对新预览并取得本次明确确认。暂不生成就停止。缺价、账号或内容变更、余量不足、超时或结果不明均停止自动流程，保留草稿，不催促重复购买，先核实原单。
