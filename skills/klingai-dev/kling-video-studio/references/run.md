# 运行与续查

生成和查询需要 Python 3.9+ 标准库。首次浏览器绑定需要 Node.js 18+。在用户项目目录执行，以安装包里 scripts/studio.py 的绝对路径调用脚本。下面用 STUDIO 指代这个路径。提示词放 UTF-8 文本文件，输入和输出留在本次项目目录。

本地检查、抽帧和拼接使用 FFmpeg，可用 FFMPEG_BIN 指定路径。以下 CLIPS 表示同目录的 clips.py。

## 账号

```bash
python3 "$STUDIO" auth
python3 "$STUDIO" bind
```

auth 校验凭据来源、区域和服务状态，并分别显示各操作的本地 4.5 权限判断 `access_45`。凭据有效不能单独证明模型权限。只在用户需要生成且同意授权时绑定。使用 Python 3.9+、Node.js 18+；Mac 使用系统钥匙串，Windows 使用 Windows 凭据管理器，Linux 使用 Secret Service。后两者需预置 Python keyring 及对应系统后端；不可用时停止，不回退文件存储，也不自动安装。可由宿主安全注入 KLING_API_KEY（优先于本机绑定）。不要粘贴密钥、授权网址或验证码。旧版明文密钥不再用于授权，不自动迁移或删除；旧区域配置仅沿用官方 API 域名，升级后需要重新授权。旧密钥请由账号管理员确认其他依赖后轮换、清理。KLING_STORAGE_ROOT 用于存储命名空间、短时权限记录及任务保护，使用当前用户私有目录；KLING_REGION 为 cn 或 sg。系统凭据按区域和存储根隔离；宿主注入的密钥须由宿主确保区域正确。

浏览器绑定向所属区域的官方服务发送每次随机设备编号、通用设备名、平台、版本及授权所需参数，不发送真实主机名。中国区业务域名 api-beijing.klingai.com，国际区 api-singapore.klingai.com。请求可带渠道和宿主枚举，DO_NOT_TRACK=1 只发送包名和版本。浏览器未能自动打开时停止，不转发授权网址。

**首次绑定与授权**

已有任务优先按[关联草稿](purchase.md)使用原命令加 `--bind-first`。有待绑定预览时，经用户同意绑定，也可使用 `python3 "$STUDIO" bind --state jobs/shot-1.json --review-id "$REVIEW_ID"`。绑定只保存关联草稿，旧确认失效。用户未授权付费时不得提交。

首次绑定或确认未扣费的额度不足，执行[购买后自动生成](after-purchase.md)所述流程。只有用户明确同意购买后生成本次预览，才可在 24 小时内按原报价和任务提交一次。其余情况遵循普通预览流程。对 480p 样片的同意不包含 1080p 转正。转正还须校验原样片有效性。使用外链视频编辑等不能固定素材内容的任务，仅提供手动确认。图片与视频分别按对应资源包核算。

## 从本地预览到一次提交

下方每条生成命令默认只做预览，返回完整提示词、素材、设定、预计生成任务数、计费类型和本地 `review_id`。此时 `generation_tasks` 为 0。加 `--dry-run` 可做纯本地检查，不写预览记录、不访问网络或系统凭据库。仅系统凭据库绑定时，dry-run 无法核实 4.5 权限，默认用 4.0。实际选择以正式预览为准。

1. 先用普通命令生成预览，将其内容展示在对话中，等用户下一条回复。一次可展示多项，须逐项列出全部提示词和参数，汇总本轮有几笔图片、视频任务。
2. 用户明确同意某项后，按**相同命令和输入**追加 `--submit-approved <该项的 review_id>`。编号由 Agent 读取。脚本检查具体请求、素材、区域和任务记录，每个编号最多提交一次。首次绑定、其他绑定、换号、换来源、更新包、改参数或超过 15 分钟均需重新预览并确认。
3. 用户修改任何内容后，沿用该项 state 重新预览并等待确认。用户撤销时运行 `python3 "$STUDIO" cancel-review --state 对应记录.json`。如果新增任务，另建 state。已生成的项目只用 collect 续查。

## 如何选择视频模型

`text-video` 和 `frames` 省略模型或传 `--model auto` 时，脚本先按账号权限选模型，再构建对应请求。读取 `model` 和 `model_selection.reason` 核实实际选择。选模诊断仅供排查，不直接复制到创作提示词或推荐语。将实际模型、清晰度、时长、预计任务数与费用类型一次讲清，之后等用户明确确认。

| 情况 | 未指定模型时的选择 |
| --- | --- |
| 规格兼容且当前操作可用（granted） | 4.5 Preview |
| 当前操作不可用（denied） | 4.0 |
| 未绑定、无法核实、结果过期或格式无效（unknown） | 4.0，不声称账号未开通 |
| 当前服务不支持（unsupported） | 4.0 |

- 可信宿主可以在核实权限后注入下文约定的短时结果。没有宿主结果时，脚本仅复用本包在 `cn` 端点 **15 分钟内** 获得的同一凭据、凭据来源、绑定批次和同一操作的真实 4.5 创建响应。只有已确认的正常业务请求获得有效任务号和受理状态才记为可用。未接入宿主且首次使用时通常为 unknown。正常授权的显式 4.5 任务获受理后，同类任务可自动选择 4.5。历史任务文件、重复查询、登录成功或资源包适用说明不能刷新权限。
- 权限记录在本机私有目录内按凭据和操作隔离，只存状态、时间和完整性校验值。15 分钟后不再采用。文生、图生和样片转正分开判断。近期受理仅说明该操作近期可用，权限可能变化，最终结果以服务端为准。即使可用，也不能推断已开通 precision。
- 用户指定 4.0 时始终按 4.0 预览。仅在用户明确要求 4.5 时可显式指定 4.5。未知时如实告知风险，明确无权限时暂停该请求。需要更改功能、切换模型时必须先给新预览。任何未授权的付费探测、自动重试、跨区域请求或静默改用另一版本都禁止。
- 4.5 创建请求返回业务码 1103 时保留原单核对保护，不重发。普通模式的该操作短期标为无权限。精准模式单独受限，拒绝精准模式不证明普通模式被禁用。一般 HTTP 403、IP 限制、余额不足、超时或内容审核失败均不判为模型未开通。确认到提交间模型发生变化时，须重新预览并获得新确认。

### 可选的宿主接入

`KLING_45_ACCESS` 是本包与可信宿主的可选约定，不属于可灵开放平台的接口字段。仅限宿主依据已核实的账号权限注入，Agent 不应自行填写、索取或伪造。普通用户无需配置。值为 JSON 对象，包含以下字段。

| 字段 | 约束 |
| --- | --- |
| `region` | 固定为 `cn` |
| `key_sha256` | 当前有效凭据去掉 Bearer 前缀后的 SHA-256 小写十六进制摘要，只在本机比对，不展示或记录 |
| `checked_at` | 宿主核实权限时的 Unix 整数秒。不可来自未来，距当前时间须不足 900 秒 |
| `text-video`、`frames`、`draft-to-video` | 各自独立的 JSON 布尔值。true 已开通，false 未开通，缺项未知 |

只注入宿主当前确认的结果。结果无效或与当前凭据不匹配时按未知处理。显式拒绝优先于本地受理记录。只有更新的有效宿主授权可以覆盖近期的拒绝。此约定仅决定预览建议，无法授予服务端权限。不可将摘要、密钥或权限数据写入提示词、命令参数、聊天及分发包。

## 视频模型和 API 路径

| 操作 | 使用 4.5 Preview 时 | 使用 4.0 时 |
| --- | --- | --- |
| text-video | POST /text-to-video/kling-4.5-preview | POST /text-to-video/kling-4.0 |
| frames | POST /image-to-video/kling-4.5-preview | POST /image-to-video/kling-4.0 |
| draft-to-video | POST /draft-to-video/kling-4.5-preview | 不支持 |
| image | 不支持 | POST /image-generation/kling-4.0 |
| reference / edit | 不支持 | POST /omni-video/kling-4.0 |

使用现有 Bearer 鉴权。4.5 Preview 沿用 `cn` 端点。未获授权或接口报错不自动换区或换模型；请先核对原单。生成入口只代理上表所列操作，未实现的能力不通过拼接模型名推测调用。

- 兼容原有宿主字段 `animate`（对应 `frames`）；二者同时提供但冲突时按未知处理。中间帧、720p 和 4k 均优先遵循规格，自动模式选 4.0。4.5 明确指定时遇到不支持的组合报错，不自动删除参数。
- 视频工作室保留 4.0 原接口：文生、图生、参考默认 5 秒，编辑未指定时不传时长；可传 3–30 秒，720p、1080p 或 4k。文生默认 16:9。4.0 图生必须有非空提示词和至少一张边界帧，支持中间帧。4.5 图生不接中间帧。生成时建议明确时长。仅多素材参考和编辑入口支持原有声音选项，不为 4.5 添加未开放的音频参数。
- 4.5：`--duration` 可传 3–45 的整数，未传则不写入请求。优先按提示词识别，识别不到默认 30 秒。`--resolution` 为 `480p` 样片或 `1080p` 直出（默认），不接受 720p。`--prompt-mode` 默认 `director`；仅在确认开通精确模式白名单并需要时用 `precision`。时长、比例显式参数优先于提示词。文本长度上限按英文 52000、非英文 22000 加权，本地按 ASCII 和非 ASCII 近似预检，最终以服务端为准。
- 4.5 文生：提示词必填；画幅 21:9、16:9、4:3、1:1、3:4、9:16 或默认 `adaptive`（从提示词识别，无法识别则 16:9）。图生：提示词可省略，首、尾帧至少一张且各最多一张，按首后尾排列；不传 `--aspect-ratio`。本地 PNG/JPEG 校验大小和尺寸后编码为 Base64；HTTPS 直链交由服务端读取，预览不访问链接。每张不超过 30 MB，宽高都至少 300px，宽高比在 2:5 至 5:2 之间。

```bash
# 用户明确选定模型时的 4.5 直出、尾帧单独使用和 4.0 模式（以下每个均为独立的本地预览）
python3 "$STUDIO" text-video --model 4.5 --prompt-file long.txt --duration 45 --aspect-ratio adaptive --resolution 1080p --state jobs/long.json
python3 "$STUDIO" frames --model 4.5 --last closing.png --duration 8 --state jobs/closing.json
python3 "$STUDIO" text-video --model 4.0 --prompt-file shot.txt --duration 5 --state jobs/legacy.json
```

### 样片到正片：先查看，再单独授权

```bash
# 第一步：本地预览，确认后按前文流程只提交 480p 样片
python3 "$STUDIO" frames --model 4.5 --first a.png --last b.png --prompt-file motion.txt --duration 8 --resolution 480p --state jobs/draft.json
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

## 镜头预览示例

```bash
# 纯文字镜头
python3 "$STUDIO" text-video --prompt-file reveal.txt --aspect-ratio 9:16 --duration 5 --resolution 1080p --state jobs/reveal-v1.json

# 从 A 到 B 的定帧转场。只指定结尾时单独传 --last；有中间关键帧可按序重复 --middle。
python3 "$STUDIO" frames --first opening.png --last closing.png --prompt-file transition.txt --duration 5 --state jobs/transition-v1.json

# A 规定外观，B 规定运镜；也可只给图或只给参考视频
python3 "$STUDIO" reference --ref image product.png --ref video "$MOTION_URL" --prompt-file motion.txt --duration 5 --state jobs/reference-v1.json

# 改原片中的一件物品，保留原声。只有确认需要时才显式指定声音处理。
python3 "$STUDIO" edit --source-url "$BASE_VIDEO_URL" --ref image new-product.png --audio original --prompt-file edit.txt --state jobs/edit-v1.json

# 单独审首帧时，先预览这一项生图请求。已有合格首帧直接复用。
python3 "$STUDIO" image --reference product.png --prompt-file first-frame.txt --aspect-ratio 9:16 --state jobs/keyframe-v1.json
```

文生视频走 text-to-video；边界帧走 image-to-video；有序参考与原片编辑走 omni-video，其中原片标为 base_video，动作参考标为 feature_video；可选关键帧走 image-generation。仅文生和不含中间帧的图生视频可按上述规则选择 4.5；其余使用 4.0。关键帧提示词中使用 @start、@mid1、@end；全能参考按传入顺序编号 @r1、@r2，编辑底片编号 @source；生图外观参考编号 @ref1。把每份素材的作用写进提示词。

图片支持本地 PNG/JPEG 或可访问的 HTTPS 地址。视频编辑、参考视频需可灵能直接读取的 HTTPS 媒体地址。如果只有本地视频，可本地审片、抽衔接帧；原片编辑需要用户提供可读取的素材地址。按素材原顺序传参。4.0 首、中、尾帧合计最多 10 张；全能参考最多 10 张图片（含首尾帧）、5 段视频（含编辑底片）。4.0 可指定单段整数时长 3–30 秒；编辑原片未约定新时长时省略。图生视频随边界图构图；首尾帧规格不一致时，先就裁切或补边取得一致意见。独立音频文件、配音合成、字幕和混音留给具备相应能力的宿主；不要把音频路径当视频参考提交。

## 查单、取文件和恢复

```bash
python3 "$STUDIO" collect --state jobs/keyframe-v1.json --wait 60 --output keyframe-v1.png
python3 "$STUDIO" collect --state jobs/transition-v1.json --wait 60 --output transition-v1.mp4
```

先保存任务记录，再提交一次。submitted、processing、not_yet_visible 或 submission_unknown 表示还需查原单。中断后用同一 state 继续 collect；服务端须能回显原外部编号；人工核对控制台中的任务号后才使用 collect --state 原记录 --task-id 已核实任务号。下载失败时继续原任务下载。输出使用新的项目文件名；确认下载完成后读取实际格式、分辨率和时长，必要时改为匹配实际格式的文件名。省略 --output 只显示就绪状态，不输出签名下载链接。未收到的成品和账单金额不得推断。

跨图像和视频的工作保留“交付项 → 使用的源文件 → state → 实际文件”的对应关系。多镜成片核对每个片段的时长、画幅、帧率和音轨，再用宿主剪辑能力按已确认分镜装配；只重做用户指定的镜头。


## 向前或向后续拍

```bash
# 例：在原片后再拍 3 秒。先查原片，取它最后一个可解码画面。
python3 "$CLIPS" inspect --source original.mp4
python3 "$CLIPS" edge --source original.mp4 --direction after --out seam.png
python3 "$STUDIO" frames --first seam.png --prompt-file continuation.txt --duration 3 --state jobs/after-v1.json
```

在对话中展示续拍预览，用户确认后在原 frames 命令上追加该预览的 `--submit-approved` 编号。取得任务号后继续：

```bash
python3 "$STUDIO" collect --state jobs/after-v1.json --wait 60 --output after-v1.mp4
python3 "$CLIPS" join --source original.mp4 --segment after-v1.mp4 --direction after --out extended-v1.mp4
python3 "$CLIPS" inspect --source extended-v1.mp4
```

前补时，edge 和 join 均用 --direction before；生成新镜头用 --last seam.png。明确选 4.5 时在 frames 命令上加 --model 4.5。若另有必须传入的商品外观图，先征得使用 4.0 的同意，同一次生成改用 reference --last seam.png --ref image product.png。用 @end 标记衔接画面，用 @r1 标记外观，不另加一个生图任务。提取的是原片第一个画面，拼接顺序为“新增镜头、原片”。只要独立片段时在 collect 后交付。整片导出会按原片显示画幅适配新增画面，输出 SDR 工作流用的 30 fps H.264 MP4；存在音轨时导出立体声 AAC，在缺少音轨的片段补静音。接缝需要连续环境声或对白时再由宿主混音。对 HDR、原始帧率或多音轨有硬性要求时，先约定保留规格的剪辑流程。输出使用新文件名。


## 不明提交和安全检查

- 在联网发送前保存任务记录与保护标记。提交不自动重试。相同配置根、凭据、区域、接口和相同请求内容，在首次结果不明时不能通过改记录文件名重发。保护不等于跨设备的服务端幂等，改变内容、凭据或清除本地标记可能绕过此功能，不得用来重试。已取得任务号后按原记录查询。不要删除或移动记录和锁文件。
- 先用原记录 collect，服务返回匹配的外部号和任务号后自动解除不明保护。无法确认时不要推测未扣费。**仅限已在原控制台核对结果及账单、且用户明确要求解除保护**时，运行 `python3 "$STUDIO" reconcile --state 原记录.json --confirmed-checked 本地追踪号`。此号为原单 tracking_id（不是预览号）。只解除对应待核对标记，不提交、不退款、不抹除原记录、不恢复旧确认。另做新任务必须重新预览并确认。
- 凭据库受系统账户权限保护，不能抵御已取得当前用户权限的恶意程序。主机程序必须保护预览、命令历史和用户素材，不记录原始命令、正文、请求、授权链接、会话参数或 HTTP 调试信息。Windows/Linux 调起浏览器时链接可能短暂出现在系统进程参数中。授权仅限受信任桌面。安全扫描与日志脱敏不替代访问控制。
- 发布前用 `python3 -B scripts/security_check.py 待发布包.zip` 离线扫描。仅支持 UTF-8 文本目录及 ZIP（含嵌套），非零返回值阻止发布。只报告条目序号、规则和行号，不打印命中内容。按 ZIP 目录顺序深度优先编号，根 ZIP 计为第 1 项。负载超限、二进制、不可读或可疑条目均需人工复核。不要把真实任务记录、密钥、内部文档、授权信息或用户材料装进包。
