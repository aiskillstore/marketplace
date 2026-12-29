# 可灵 B 端执行

命令从包根目录运行。Python 3.9+；首次浏览器绑定需要 Node.js 18+。项目工作目录用绝对路径也可。将示例路径和 example.org 素材替换为用户已授权、接口可读取的真实输入。

## 账号和渠道

已有凭据可通过 KLING_API_KEY 或本机绑定凭据使用。查看状态用 python3 scripts/studio.py auth；首次绑定用 python3 scripts/studio.py bind。区域为 KLING_REGION=cn 或 sg。由宿主安全地注入密钥，聊天与任务文件中无需包含密钥。浏览器仅用于授权。

请求的 User-Agent 包含本包标识、版本和 channel=skillstore；DO_NOT_TRACK=1 时仅发送包名和版本。渠道与调用宿主分别记录。

## 预览、确认与查单

在素材足够时先不带提交参数运行生成命令，保存 review_id。加 --dry-run 只做离线参数检查。把全部提示词或逐字稿、素材用途、模型/能力、画幅/时长、任务数和预计消耗给用户。多任务展示总数与逐项费用。已有账号报价可用 --estimate 标注单价、币种和来源。只在用户明确同意这组参数后，给原命令追加 --submit-approved REVIEW_ID。更换账号、素材、提示词或规格后重新预览。每次新任务使用不同的 state 路径；提交不明时保留同一记录并查询原单。

## 专项媒体接口

本包的专项任务用 python3 scripts/media_tools.py collect --state 原记录.json，附 --output 新文件路径 可下载。取消预览用 python3 scripts/media_tools.py cancel-review --state 原记录.json。数字人和配乐可按相同 state 再查询；TTS 优先读取提交回执，提交中断时核对原账号记录。收费单位为资源包 Units，实际金额取决于账号合同；交付服务端实际扣量及任务号。

运行 python3 scripts/media_tools.py voices --language zh 或 en 列出随包预设 ID 和名称，线上供给以账号实际返回为准。每段上限 1000 字符。成功回执提供音频 media_id、URL、时长。

接口与计费依据可复核可灵官方文档。https://kling.ai/document-api/productBilling/billingMethod

TTS 接口文档：https://kling.ai/document-api/api/video/avatar/text-to-speech

## 可选视频生成（本包已启用）

- 文生视频入口：`python3 scripts/studio.py text-video`；POST `/text-to-video/kling-4.0`。
- 图生视频入口：`python3 scripts/studio.py animate`；POST `/image-to-video/kling-4.0`，支持首帧及可选尾帧。
- 两者使用现有账号授权、确认预览和防重复提交机制。查询与下载统一用 `python3 scripts/studio.py collect --state 原记录.json --output 新文件.mp4`；不是 `media_tools.py collect`。
- 视频时长为 3–30 秒整数；本包默认 5 秒。分辨率为 720p、1080p 或 4k，本包默认 1080p。文生视频画幅默认 16:9，支持 21:9、16:9、9:16、1:1、4:3、3:4；图生视频不单独设置画幅。
- 本地图片格式、文件头及 30 MB 上限由命令检查；宽高至少 300px、宽高比 2:5–5:2 须在预览前核实。HTTPS 图片由使用者确认可访问及满足图片规格，服务端仍可能拒绝无效素材。
- `--dry-run` 仅离线检查及展示请求，不创建生成任务。正常不带提交参数时保存确认预览；只有确认后追加 `--submit-approved REVIEW_ID` 才提交。
- 每段视频单独预览、确认及计费；没有账号报价时不编造价格。回收时列出实际返回的 usage / 扣量，最终时长以 `usage.output_duration` 为准，金额以账号账单为准。
- 提交异常保留原记录，仅查询原单；不自动换模型或重提。生成视频后回看实际对白与音轨，再制作字幕，不把配音试听自动混入成片。

官方接口依据（2026-12-10 核对）：
- https://kling.ai/document-api/api/video/4-0/text-to-video
- https://kling.ai/document-api/api/video/4-0/image-to-video
