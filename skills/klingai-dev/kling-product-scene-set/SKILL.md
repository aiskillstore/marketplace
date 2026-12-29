---
name: kling-product-scene-set
version: "2.0.0"
description: 用同一 SKU 的商品实拍，按一句平台口令策划或生成多平台电商商品套图。适用于淘宝、天猫、小红书商品卡与笔记、拼多多、京东、1688、Alibaba.com、亚马逊、抖音电商、快手小店及 TikTok Shop。支持白底首图、规格细节、卖点与生活方式图、旧头图风格复用、跨平台导出和单张返修。可只出策划，也可用可灵生成单张商品图或整套图片。
permissions:
  - env
  - network
  - shell
metadata: {"openclaw": {"requires": {"bins": ["node"]}, "primaryEnv": "KLING_API_KEY", "homepage": "https://klingai.com/document-api/"}, "distribution_channel": "skillstore", "version": "2.0.0", "tags": "skillstore"}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


# 多平台电商商品套图

输入同一商品的实拍、一句用途口令和商家已确认的规格或文案。交付按平台和发布顺序排列的独立图片与逐图清单。`{baseDir}` 是本 Skill 目录。

## 先定每个平台的张数

- “做一张首图／封面”只规划并交付 1 张。“每个平台各一张”则每个平台各建 1 个图位。
- “做一套／上架套图”未指定张数时，每个平台先规划 4–6 张。优先安排首图、第二角度、细节和使用场景；有资料再加入规格、清单或包装。同一句里的“淘宝一套、小红书一张封面”分别处理。
- 用户指定张数时区分“共 N 张”和“每个平台 N 张”。4–6 张是策划默认值；以目标站点、类目、图位当期硬性要求为准。缺素材时替换可选图位，必须实拍但未提供的图位列为待补。只做部分素材时注明整套上架还缺什么。

## 从口令到图单

1. **定发布位置。** 从口令、店铺链接和上下文确定平台、站点、类目及上架或内容用途。读[平台口令与图位表](references/channel-planning.md)并匹配[带出处的规则](references/platform-rules.json)。不同站点、商品卡和内容封面分别排图；只有会改变交付且无从判断的歧义才追问，其他已确定的目标继续。规则快照不能代替当前商家后台要求，未核实的规则标记待核。
2. **锁定商品事实。** 在 `identity` 和 `photos` 登记 SKU、色泽、比例、部件、Logo 朝向、可见文字及配件。规格、材质、包装数量与卖点只采用相应型号的已确认资料。标签、背面或内部结构看不到就补拍。旧头图、竞品参考和节日海报以 `style_ref` + `style_role` 仅约束版式、布光或配色；每次生图始终使用本 SKU 实拍。
3. **逐图写清购买问题。** 参考[多平台项目模板](examples/multichannel.json)或[旧版单渠道模板](examples/suite.json)，在 `slots` 中按发布顺序记录发布目标、用途、问题、事实出处、构图、画幅及允许上屏的文字。首图回答“买的是什么”。强制要求缺素材写 `missing`；可选卖点缺证据就换图位。语言、单位和适用条件按站点选择。合格原图写 `reuse`；本地排版或压缩加 `export`；跨平台共享前一张的实际文件用 `from_slot`。
4. **核算并确认。** 运行 `plan`，报出各平台的选定张数和合计、直接复用、跨平台共享、本地导出、待补及实际新增付费任务数。本地导出与素材来源可以重叠。用户只要策划时直接交图单。多张图且要新增可灵任务时，在第一张付费提交前展示本次计划，说明提示词和参考图会发送给可灵，问“是否按这个方案开始生成？”并等待明确同意。点名平台、指定张数、已绑定账号或批准过其他批次都不等同于同意本批；改量或改平台先重算。拒绝或未回复时停在图单。
5. **从首张到整套。** 确认后同一方案只确认一次，先选实拍或生成首张，核对商品与视觉方向，再逐张执行；经同意可把首张真实文件用作后续 `style_ref`。单张按明确的可灵生图请求执行；若用户没有指定可灵，先告知素材去向并确认。复用、本地导出、续查已有任务无需付费确认。新增付费图位或付费重试先说明变化并确认；单图失败保留其他已完成图。

## 执行、下载与返修

运行环境为 Node.js 18+。在独立项目目录内建立 `suite.json`（把模板素材替换成实际文件），以下命令在项目目录运行。`scene-set.mjs` 只负责本地图单和交付报告；可灵操作直接用标准 `kling.mjs`。

```bash
node "{baseDir}/scripts/scene-set.mjs" plan --project suite.json
```

1. **生成。** 仅对 `plan` 中 `mode: image`、`status: planned` 的图位提交；`needs_confirmation` 为 `true` 时先等用户确认。按 `photos` 顺序传实拍，风格图最后传入，用 `@image_1` 等依次引用。提示词写明 SKU 特征、该图位的构图和规则，只允许有依据的上屏文案；文案由本地 `export.caption` 排版时，生图不叠加文案。每图位提交一张，不用组图或长页替代。

   提交前按图位和 `image_take`（默认 1）新建 `jobs/<图位>/image-vN.json`，先写 `{"status":"submission_unknown"}`；若已存在，读取原回执，不覆盖、不再次提交。同一图位版本只执行一次提交。示例用默认图片模型 `kling-4.0`：

   ```bash
   node "{baseDir}/scripts/kling.mjs" image --image "inputs/front.jpg,inputs/style.jpg" --prompt "保持 @image_1 的商品外观，仅参考 @image_2 的布光" --aspect_ratio 3:4 --resolution 2k --result_type single --n 1 --no-wait
   ```

2. **续查与下载。** 拿到回执后，在同一 JSON 中记下 `task_id`、`status`（例如 `submitted`）和实际 `api_base`（配置的或 Core 探测成功的基址）。已有任务用原 ID 和原基址直接查询；需要切换时仅为该 CLI 进程设置 `KLING_API_BASE`，不使用冲突的 `KLING_API_BASE_TEST`。旧回执仅有 `region` 时，`cn` 对应国内、`sg` 对应国际。已下载的文件直接复用；没有任务 ID 时先核对原区域控制台，不另起任务。

   ```bash
   node "{baseDir}/scripts/kling.mjs" image --task_id "TASK_ID" --download --output_dir "./media/X01/image-v1"
   ```

   成功后把 `status` 更新为 `succeeded`，将 CLI 的 `Saved` 路径记为 `artifact`（相对项目目录；文件名以真实落盘为准）。终止失败写 `failed`；查询或下载失败仍续查原任务，不自动重提。

3. **交付。** 运行 `node "{baseDir}/scripts/scene-set.mjs" report --project suite.json`，按顺序解析复用和依赖，导出到 `exports/` 并生成 `product-delivery.json`。只有本地图片导出和技术验收需要图像库：在项目目录运行 `npm install --no-save sharp@0.33.5`（需要 Node.js 18.17+ 或该版本支持的更新 Node.js）；不影响 Core 或策划。打开每张图对照实拍核对颜色、轮廓、部件与数量、标识、包装小字及卖点，再核对首图背景、主体占幅、裁切、文案和道具。技术通过后，将报告的 `review_key` 写入对应图位 `review.key`，设置 `result`（`pass` / `fail`）以及 `notes`（视觉结论和待核规则），再运行 `report`。未核实的平台要求或无法技术验收的产物只能标为待核或创意稿。

- 本地图片路径相对项目 JSON 所在目录，不能含逗号；目录外素材可通过 `KLING_MEDIA_ROOTS` 指定允许目录（逗号分隔），或使用 `KLING_ALLOW_ABSOLUTE_PATHS=1`。参考图最多 10 张（含风格图），用 PNG/JPEG、30 MB 内、短边至少 300px、宽高比在 `2:5` 到 `5:2`。CLI 将批准的本地参考图编码后随请求发送；远程参考用可灵能访问的 HTTPS URL。待复用的远程原图需保存到项目内后才能做本地验收。
- 返修只改指定图位：本地裁切或排字重跑 `report`；改动已提交图位的生图输入时不要把旧回执当成新结果，确需付费重生成且用户同意才增加 `image_take`。共享图只更改某一平台版本时，为其单独导出或解除共享；改公共源图时检查所有引用图位。以新文件对应的 `review_key` 为准。最终列出各平台有序图单、文件与任务 ID（如有）、复用或生成方式、技术及视觉结果、待补和待核项。

## 账号与计费

只在需要提交或续查时使用当前用户的可灵 B 端账号。沿用 Core 鉴权：进程 `KLING_API_KEY` 优先，其次 `~/.config/kling/.credentials` 的 `[default] api_key`，均作为 Bearer，不签 JWT，不识别 `KLING_TOKEN` 或旧 AK/SK；可用 `KLING_STORAGE_ROOT` 共用同一用户的私有凭据目录，多用户分别隔离。`kling.env` 只从该存储目录读取非凭据配置（进程优先），不能存 API Key。需要指定区域时使用 `KLING_API_BASE`；未配置时 Core 可探测官方节点并保存结果。国内为 `https://api-beijing.klingai.com`，国际为 `https://api-singapore.klingai.com`。

首次或需重新绑定时，先征得用户同意后执行 `node {baseDir}/scripts/kling.mjs account --bind-url`（重绑时加 `--force`）。打开官方设备授权链接并保留轮询进程，绑定成功后再开始提交；无凭据时 Core 本身也会尝试设备绑定。凭据被拒时若进程仍设置旧 Key，先更新或清除旧值，不自动切换地区。可通过 `account --help` 查看 `--configure`、`--import-env` 等选项。项目 JSON、任务回执、报告、终端日志和对话都不要写入或展示密钥。每次新提交可计费；不试提交、不自动付费重试。
