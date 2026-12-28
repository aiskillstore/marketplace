# 运行与续查

本包渠道标识为 `skillstore`，包名与版本为 `kling-scene-blocking-camera-planning/2.3.0`。生成和查询需要 Python 3.9+ 标准库。首次浏览器绑定需要 Node.js 18+。在用户项目目录执行，以安装包里 scripts/studio.py 的绝对路径调用脚本。下面用 STUDIO 指代这个路径。提示词放 UTF-8 文本文件，输入和输出留在本次项目目录。

## 账号

```bash
python3 "$STUDIO" auth
python3 "$STUDIO" bind
```

auth 校验凭据来源、区域和服务状态，并分别显示各操作的本地 4.5 权限判断 `access_45`。凭据有效不能单独证明模型权限。只在用户需要生成且同意授权时绑定。使用 Python 3.9+、Node.js 18+；Mac 使用系统钥匙串，Windows 使用 Windows 凭据管理器，Linux 使用 Secret Service。后两者需预置 Python keyring 及对应系统后端；不可用时停止，不回退文件存储，也不自动安装。可由宿主安全注入 KLING_API_KEY（优先于本机绑定）。不要粘贴密钥、授权网址或验证码。旧版明文密钥不再用于授权，不自动迁移或删除；旧区域配置仅沿用官方 API 域名，升级后需要重新授权。旧密钥请由账号管理员确认其他依赖后轮换、清理。KLING_STORAGE_ROOT 用于存储命名空间、短时权限记录及任务保护，使用当前用户私有目录；KLING_REGION 为 cn 或 sg。系统凭据按区域和存储根隔离；宿主注入的密钥须由宿主确保区域正确。

浏览器绑定向所属区域的官方服务发送每次随机设备编号、通用设备名、平台、版本及授权所需参数，不发送真实主机名。中国区业务域名 api-beijing.klingai.com，国际区 api-singapore.klingai.com。请求可带渠道和宿主枚举，DO_NOT_TRACK=1 只发送包名和版本。浏览器未能自动打开时停止，不转发授权网址。

**首次绑定后重新确认。** 有任务用 `--bind-first`，无任务用 `bind` 完成授权，运行 `auth` 核对后，用原生成命令重新预览。首次绑定前的编号无效。兼容旧式 `bind --state … --review-id …` 调用，但绑定成功也只返回 `needs_new_review`，须重新展示本次账号、模型、素材与费用并等待确认。绑定不创建生成任务。预览从创建开始最多 15 分钟，重复查看不续期。编号仅供调用方使用，不发布到聊天或日志。

## 从本地预览到一次提交

下方每条生成命令默认只做预览，返回完整提示词、素材、设定、预计生成任务数、计费类型和本地 `review_id`。此时 `generation_tasks` 为 0。加 `--dry-run` 可做纯本地检查，不写预览记录、不访问网络或系统凭据库。仅系统凭据库绑定时，dry-run 无法核实 4.5 权限，默认用 4.0。实际选择以正式预览为准。

1. 需要显示已核实的账号报价时增加 `--estimate`，仅供用户核对，不发送至生成接口，改价后重新确认。先用普通命令生成预览，将其内容展示在对话中，等用户下一条回复。一次可展示多项，须逐项列出全部提示词和参数，汇总本轮有几笔图片、视频任务。
2. 用户明确同意某项后，按**相同命令和输入**追加 `--submit-approved <该项的 review_id>`。编号由 Agent 读取。脚本检查具体请求、素材、区域和任务记录，每个编号最多提交一次。绑定、换号、换来源、更新包、改参数或超过 15 分钟均需重新预览并确认。
3. 用户修改任何内容后，沿用该项 state 重新预览并等待确认。用户撤销时运行 `python3 "$STUDIO" cancel-review --state 对应记录.json`。如果新增任务，另建 state。已生成的项目只用 collect 续查。

## 预览示例

以下是分开的示例。使用前把提示词、路径和远程素材替换为项目中的真实输入。提示词内引用图像时按传入顺序写 @ref1、@ref2，并说明每张图要保留什么；视频首尾帧是 @start、@end。中间帧按时间顺序使用 @mid1、@mid2。参考和编辑的 `--ref` 素材按传入顺序使用 @r1、@r2，原片用 @source。

```bash
# 文生图；有角色图时增加 --reference hero.png。默认一张 2K。
python3 "$STUDIO" image --prompt-file cover.txt --aspect-ratio 3:4 --state jobs/cover-A.json

# 纯文字视频预览
python3 "$STUDIO" text-video --prompt-file shot.txt --duration 5 --aspect-ratio 9:16 --state jobs/shot-1.json

# 图生视频沿用首帧画幅，需要时加 --last 尾帧路径
python3 "$STUDIO" animate --first chosen-cover.png --prompt-file motion.txt --duration 5 --state jobs/animation-B.json

```

图片输入可用本地 PNG/JPEG 或授权可读的 HTTPS 链接。若用户有严格画幅要求，先确认首帧的构图。

## 如何选择视频模型

`text-video` 和 `animate` 省略模型或传 `--model auto` 时，脚本先判断必须保留的规格，再核对当前账号对该操作的权限。预览中展示 `model` 和 `model_selection.reason`。将实际模型、清晰度、时长、预计任务数与费用类型一次讲清，之后等用户明确确认。

| 情况 | 未指定模型时的选择 |
| --- | --- |
| 中间帧、仅尾帧、720p、4K、指定动态范围、参考生成或原片编辑 | 4.0，保留要求 |
| 北京区，规格兼容且当前操作有有效授权依据（granted） | 4.5 Preview |
| 北京区，明确无权限（denied） | 4.0 |
| 未绑定、无法核实、结果过期或格式无效（unknown） | 4.0，不声称账号未开通 |
| 国际区（unsupported） | 4.0 |

- 可信宿主可以在核实权限后注入下文约定的短时结果。没有宿主结果时，脚本仅复用本包在北京区 **15 分钟内** 获得的同一凭据、凭据来源、绑定批次和同一操作的真实 4.5 创建响应。只有已确认的正常业务请求获得有效任务号和受理状态才记为可用。未接入宿主且首次使用时通常为 unknown。正常授权的显式 4.5 任务获受理后，同类任务可自动选择 4.5。历史任务文件、重复查询、登录成功或资源包适用说明不能刷新权限。
- 权限记录在本机私有目录内按凭据和操作隔离，只存状态、时间和完整性校验值。15 分钟后不再采用。文生、图生和样片转正分开判断。近期受理仅说明该操作近期可用，权限可能变化，最终结果以服务端为准。即使可用，也不能推断已开通 precision。
- 用户指定 4.0 或 3 Omni 时按所选模型校验和预览，无需 4.5 权限。仅在用户明确要求 4.5 时可显式指定 4.5。未知时如实告知风险，明确无权限时暂停该请求。需要更改功能、切换模型时必须先给新预览。任何未授权的付费探测、自动重试、跨区域请求或静默改用另一版本都禁止。
- 4.5 创建请求返回业务码 1103 时保留原单核对保护，不重发。普通模式的该操作短期标为无权限。精准模式单独受限，拒绝精准模式不证明普通模式被禁用。一般 HTTP 403、IP 限制、余额不足、超时或内容审核失败均不判为模型未开通。确认到提交间模型发生变化时，须重新预览并获得新确认。

### 可选的宿主接入

`KLING_45_ACCESS` 是本包与可信宿主的可选约定，不属于可灵开放平台的接口字段。仅限宿主依据已核实的账号权限注入，Agent 不应自行填写、索取或伪造。普通用户无需配置。值为 JSON 对象，包含以下字段。

| 字段 | 约束 |
| --- | --- |
| `region` | 固定为 `cn` |
| `key_sha256` | 当前有效凭据去掉 Bearer 前缀后的 SHA-256 小写十六进制摘要，只在本机比对，不展示或记录 |
| `checked_at` | 宿主核实权限时的 Unix 整数秒。不可来自未来，距当前时间须不足 900 秒 |
| `text-video`、`animate`、`draft-to-video` | 各自独立的 JSON 布尔值。true 已开通，false 未开通，缺项未知 |

图生还兼容 `frames` 字段。若与 `animate` 冲突则视为未知。只注入宿主当前确认的结果。结果无效或与当前凭据不匹配时按未知处理。显式拒绝优先于本地受理记录。只有更新的有效宿主授权可以覆盖近期的拒绝。此约定仅决定预览建议，无法授予服务端权限。不可将摘要、密钥或权限数据写入提示词、命令参数、聊天及分发包。

## 视频模型和 API 路径

以下路径使用可灵 B 端 API，创建任务均为 POST。按预览记录中的模型和接口执行。

| 操作 | 4.5 Preview（北京区） | 4.0 | 3.0 Omni（仅显式选择） |
| --- | --- | --- | --- |
| text-video | /text-to-video/kling-4.5-preview | /text-to-video/kling-4.0 | /omni-video/kling-3.0-omni |
| animate | /image-to-video/kling-4.5-preview | /image-to-video/kling-4.0 | /omni-video/kling-3.0-omni |
| reference、edit | 不支持 | /omni-video/kling-4.0 | /omni-video/kling-3.0-omni |
| draft-to-video | /draft-to-video/kling-4.5-preview | 不支持 | 不支持 |
| image | 不支持 | /image-generation/kling-4.0 | 本包不提供 |

使用现有 Bearer 鉴权。生成前确认素材顺序、完整提示词、实际模型和规格。未获授权或接口报错不自动换区、换模型、拆段或重发。3 Omni 的文生视频也走 Omni 接口，提示词作为 `contents` 的一项，不复用普通文生的请求格式。

- **4.0** 可用 `--model 4` 或 `--model 4.0`。视频 3–30 秒，默认 5 秒，编辑未给时长时按原片处理。支持 720p、1080p 或 4k。指定 `--dynamic-range hdr` 时需 1080p 或 4k。文生默认 16:9。图生需非空提示词和至少一张边界帧，首、中、尾帧合计最多 10 张。参考或编辑最多 10 张图及 5 段视频，含边界帧与原片，可按需选 `--audio native` 或有输入视频时选 `--audio original`。
- **3.0 Omni** 可用 `--model 3omni`、`--model 3.0-omni` 或 `--model kling-3.0-omni`。3–15 秒，默认 5 秒，720p、1080p 或 4k。可选 16:9、9:16 或 1:1，图生沿用首帧。需非空提示词。指定尾帧时须同时提供首帧。不支持中间帧。最多 7 张图，有输入视频时限 1 段视频和 4 张图，含边界帧。纯文字或图片输入可选 `native` 或 `off`，动作视频参考仅可选 `off`，原片编辑仅可选 `original` 或 `off` 且关闭多镜头。未指定声音时按接口默认处理。不能用样片转正命令替代生成。
- **参考与编辑** 分别使用 `reference` 和 `edit`。图可用本地 PNG/JPEG 或 HTTPS。视频需已获授权且服务可读的 HTTPS 直链。不要将用户文件自行公开上传。保留输入顺序与角色，参考视频用 `feature_video`，待编辑底片用 `base_video`。预览只显示远程素材指纹，向用户说明对应素材用途。若内容可变，提交前核实仍是原素材，变更后重做预览。
- **4.5 Preview** 只适用于表中列明的操作。`--duration` 可传 3–45 的整数，未传则不写入请求。优先按提示词识别，识别不到默认 30 秒。`--resolution` 为 `480p` 样片或 `1080p` 直出（默认），不接受 720p。`--prompt-mode` 默认 `director`；仅在确认开通精确模式白名单并需要时用 `precision`。时长、比例显式参数优先于提示词。文本长度上限按英文 52000、非英文 22000 加权，本地按 ASCII 和非 ASCII 近似预检，最终以服务端为准。
- 4.5 文生：提示词必填；画幅 21:9、16:9、4:3、1:1、3:4、9:16 或默认 `adaptive`（从提示词识别，无法识别则 16:9）。图生：提示词可省略，必须有一张首帧，可再加一张尾帧，不接受仅尾帧，按首后尾排列；不传 `--aspect-ratio`。本地 PNG/JPEG 校验大小和尺寸后编码为 Base64；HTTPS 直链交由服务端读取，预览不访问链接。每张不超过 30 MB，宽高都至少 300px，宽高比在 2:5 至 5:2 之间。

```bash
# 用户明确选定模型时的 4.5 直出、首尾帧和 4.0 模式（以下每个均为独立的本地预览）
python3 "$STUDIO" text-video --model 4.5 --prompt-file long.txt --duration 45 --aspect-ratio adaptive --resolution 1080p --state jobs/long.json
python3 "$STUDIO" animate --model 4.5 --first opening.png --last closing.png --duration 8 --state jobs/closing.json
python3 "$STUDIO" text-video --model 4.0 --prompt-file shot.txt --duration 5 --state jobs/legacy.json
# 自动选择 4.0，保留挂灯动作的中间帧
python3 "$STUDIO" animate --first a.png --middle hook.png --last b.png --prompt-file lift.txt --duration 6 --state jobs/hook.json
# 用户指定 3 Omni，保留外观参考
python3 "$STUDIO" reference --model 3omni --ref image hero.png --ref image room.png --aspect-ratio 16:9 --prompt-file shot.txt --duration 8 --state jobs/omni.json
# 自动选择 4.0，输入原片并保留声音。先将 SOURCE_URL 设为获授权的原片 HTTPS 地址
python3 "$STUDIO" edit --source-url "$SOURCE_URL" --audio original --prompt-file fix.txt --state jobs/revise.json
```

### 样片到正片：先查看，再单独授权

```bash
# 第一步：本地预览，确认后按前文流程只提交 480p 样片
python3 "$STUDIO" animate --model 4.5 --first a.png --last b.png --prompt-file motion.txt --duration 8 --resolution 480p --state jobs/draft.json
# 样片提交后查原单，记录产物和到期时间；不要因等待超时重新提交
python3 "$STUDIO" collect --state jobs/draft.json --wait 60 --output sample.mp4
# 用户选中成功的样片后，创建新的转正预览，不是直接提交
python3 "$STUDIO" draft-to-video --draft-state jobs/draft.json --state jobs/final.json
# 单独确认并提交正片后查询新任务
python3 "$STUDIO" collect --state jobs/final.json --wait 60 --output final.mp4
```

- 生成 480p 后通过 GET /tasks 的结果 `data[].outputs[].id` 取得 `draft_id`，禁止把任务号代入。`collect` 会把样片 ID、毫秒时间戳 `expires_at`、UTC 截止时间与可用的计费时长写回记录。向用户按其时区说明到期时间。生成成功后约 14 天可转正，以接口截止时间为准；媒体文件保留 30 天，能下载不代表能转正。
- `--draft-state` 必传，必须是本包已查询成功的原样片记录。可附 `--draft-id` 核对，不能只凭一个 ID 直接扣费。提交前用原凭证复查状态、产物和有效期。转正请求只有 `draft_id`、固定 `settings.resolution=1080p` 和新的外部任务号；不要传 prompt、contents、时长、画幅、提示词模式等。用户变更内容时重新做视频。正片和样片分开计费，多次转正每次收费，须各用新记录和新确认。
- 任务查询使用 `task_ids` 或 `external_task_ids` 二选一。4.5 成功后返回的视频实际时长 `actual_duration` 与 `usage.output_duration` 对应的计费时长 `output_duration` 可能不同。按计费时长核算；转正沿用样片计费时长。如接口返回 `billing`，区分现金、积分、刊例价与实扣，不用示例单价报价。账号凭证变化时先切回原凭证。旧版 4.0 任务记录仍可用原区域续查。

## 查单、取文件和恢复

```bash
python3 "$STUDIO" collect --state jobs/cover-A.json --wait 60 --output cover-A.png
python3 "$STUDIO" collect --state jobs/animation-B.json --wait 60 --output animation-B.mp4
```

先保存任务记录，再提交一次。submitted、processing、not_yet_visible 或 submission_unknown 表示还需查原单。中断后用同一 state 继续 collect；服务端须能回显原外部编号；人工核对控制台中的任务号后才使用 collect --state 原记录 --task-id 已核实任务号。下载失败时继续原任务下载。输出使用新的项目文件名；确认下载完成后读取实际格式、分辨率和时长，必要时改为匹配实际格式的文件名。省略 --output 只显示就绪状态，不输出签名下载链接。未收到的成品和账单金额不得推断。

跨图像和视频的工作保留“交付项 → 使用的源文件 → state → 实际文件”的对应关系。多镜成片核对每个片段的时长、画幅、帧率和音轨，再用宿主剪辑能力按已确认分镜装配；只重做用户指定的镜头。


## 不明提交和安全检查

- 在联网发送前保存任务记录与保护标记。提交不自动重试。相同配置根、凭据、区域、接口和相同请求内容，在首次结果不明时不能通过改记录文件名重发。保护不等于跨设备的服务端幂等，改变内容、凭据或清除本地标记可能绕过此功能，不得用来重试。已取得任务号后按原记录查询。不要删除或移动记录和锁文件。
- 先用原记录 collect，服务返回匹配的外部号和任务号后自动解除不明保护。无法确认时不要推测未扣费。**仅限已在原控制台核对结果及账单、且用户明确要求解除保护**时，运行 `python3 "$STUDIO" reconcile --state 原记录.json --confirmed-checked 本地追踪号`。此号为原单 tracking_id（不是预览号）。只解除对应待核对标记，不提交、不退款、不抹除原记录、不恢复旧确认。另做新任务必须重新预览并确认。
- 凭据库受系统账户权限保护，不能抵御已取得当前用户权限的恶意程序。主机程序必须保护预览、命令历史和用户素材，不记录原始命令、正文、请求、授权链接、会话参数或 HTTP 调试信息。Windows/Linux 调起浏览器时链接可能短暂出现在系统进程参数中。授权仅限受信任桌面。安全扫描与日志脱敏不替代访问控制。
- 发布前用 `python3 -B scripts/security_check.py 待发布包.zip` 离线扫描。仅支持 UTF-8 文本目录及 ZIP（含嵌套），非零返回值阻止发布。只报告条目序号、规则和行号，不打印命中内容。按 ZIP 目录顺序深度优先编号，根 ZIP 计为第 1 项。负载超限、二进制、不可读或可疑条目均需人工复核。不要把真实任务记录、密钥、内部文档、授权信息或用户材料装进包。

首次有创作任务时，优先按[关联草稿与恢复生成](purchase.md)绑定并开启检测。恢复任务使用该说明中的新确认方式。

本地 PNG 与 JPEG 先检查文件类型、尺寸和完整性，已安装 Pillow 时再做解码校验。未安装时仅做结构校验。不会自动安装依赖。
