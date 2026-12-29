# 运行可灵 V4 视频任务

在用户的工作目录运行。将 `VIDEO` 设为安装目录内 `scripts/video.py` 的绝对路径。生成和查单需要 Python 3.9+，首次浏览器授权需要 Node.js 18+。可灵账号凭证优先取 `KLING_API_KEY`，也可复用本机已有的可灵绑定。区域支持 `KLING_REGION=cn` 和 `sg`，默认 cn，已有区域配置时沿用配置。

## 本地预览

将确认使用的完整提示词存为 UTF-8 的 `shot.txt`。下列示例分别代表独立的创作请求，按用户输入选一条即可。

```bash
# 一句话创意，生成竖屏视频
python3 "$VIDEO" text-video --prompt-file shot.txt --aspect-ratio 9:16 --state jobs/text.json

# 用 Flash 试拍 5 秒竖屏样片
python3 "$VIDEO" text-video --model kling-4.0-flash --duration 5 --aspect-ratio 9:16 --prompt-file shot.txt --state jobs/flash.json

# 第一帧必须是这张商品照
python3 "$VIDEO" frames --first product.jpg --prompt-file shot.txt --state jobs/product.json

# 指定结尾；如果还要控制中间画面，加入 --first 和可重复的 --middle
python3 "$VIDEO" frames --last poster.png --prompt-file shot.txt --state jobs/end.json

# 以闭盒图开场，以开盒图结束，生成 8 秒
python3 "$VIDEO" frames --first closed.png --last open.png --duration 8 --prompt-file shot.txt --state jobs/box.json

# @r1 指定商品外观，@r2 指定运镜，@r3 指定对白音色
python3 "$VIDEO" reference --ref image product.jpg --ref video "$MOTION_URL" --ref voice "$VOICE_ID" --aspect-ratio 9:16 --prompt-file shot.txt --state jobs/refs.json

# 原片中替换一个商品。edit.txt 里用 @source 指原片、@r1 指参考图
python3 "$VIDEO" edit --source-url "$SOURCE_VIDEO_URL" --ref image cup.png --audio original --prompt-file edit.txt --state jobs/cup.json

# 用 Flash 修改原片并生成新对白。dialogue.txt 写修改内容、说话人和逐字台词
python3 "$VIDEO" edit --model kling-4.0-flash --source-url "$SOURCE_VIDEO_URL" --audio native --prompt-file dialogue.txt --state jobs/dialogue.json
```

预览不联网。追加 `--dry-run` 仅检查参数，不写预览记录。普通预览创建本地 `review_id`，记住所选命令及其 state。需要额外的带水印版本时加 `--watermark`。标准版可用 `--model kling-4.0` 显式选择。Flash 单首帧用 `frames --model kling-4.0-flash --first product.jpg`，提示词直接描述首帧怎样动起来。标准版点名 4K HDR 时使用 `--resolution 4k --dynamic-range hdr`。

## 素材与请求

- 标准版关键帧按首、中、尾排序，最多 10 张。Flash 图生只收一张首帧。Flash 需要固定尾帧时，使用 `reference --model kling-4.0-flash --last end.png`，可同时传 `--first start.png`。全能参考的边界帧使用 `@start`、`@end`。图片可使用 HTTPS 地址或本地 JPEG / PNG，每张最大 30 MB，宽高至少 300 像素，宽高比在 2:5 至 5:2 之间。图生沿用输入图画幅。标准版若有不同画幅的边界帧，先明确如何裁切或补边。
- 图或运镜参考用 `reference`。原片编辑用 `edit` 并提供一段 `--source-url` 原片，对应 `base_video` 和 `@source`。两种操作均可追加 `--ref image` 或 `--ref video`。这些额外素材依次编号为 `@r1`、`@r2`。最多 10 张图片、5 段视频（含原片），本包每次合计最多 15 份素材。
- 视频使用可灵可读取的 HTTPS MP4 / MOV 媒体直链，每段最大 300 MB。标准版每段 3–30 秒，总时长最多 30 秒；Flash 每段 3–20 秒，总时长最多 20 秒。预览在本地运行，无法从远程链接核实视频时长和格式；提交前按已知素材属性核对。只有本地视频时，使用用户已有的可分享链接，或经用户授权后上传至其指定的托管位置。
- 编辑默认 `--audio original`，沿用原片音轨。要按新画面生成对白或环境音，指定 `--audio native`。编辑默认不显式传输出时长，服务端优先采用提示词中明确的目标时长，否则沿用原片时长。默认画幅 `adaptive`，提示词未指定时优先跟随原片；默认输出分辨率为 720p。
- 两个模型均可在提示词里写角色和对白。指定已有音色时选标准版，用 `--ref voice <voice_id>`，最多 3 个。此时声音应选 `native`。用 Flash 时，通过台词和声音描述引导生成。
- 文生、图生分别调用 `/text-to-video/{model}`、`/image-to-video/{model}`。参考创作与原片编辑均调用 `/omni-video/{model}`，通过素材角色区分。模型值为 `kling-4.0` 或 `kling-4.0-flash`。[可灵 4.0 与 Flash 能力说明](https://kling.ai/document-api/api/usage-guide/kling-4-0) · [Flash 全能参考接口](https://kling.ai/document-api/api/video/4-0-flash)
- 计费先按模型、分辨率和有无视频输入选单价。无视频输入时按输出秒数计费。有原片或参考视频时，若输入总时长小于等于输出时长，计输出秒数的两倍，否则计输入与输出秒数之和。例如，8 秒原片生成 5 秒成片，基础计费时长为 13 秒。标准版 HDR 附加费按输出秒数另算。预览的 `billing_estimate` 返回预计基础计费秒数，时长未知时给出公式。已知参考或编辑视频总时长时传 `--input-video-seconds 8`，这是仅供本地估算的参数。编辑时如需固定输出秒数，另传 `--duration`。预览中的金额须按已核实的账号适用单价换算，实际用量和费用取自任务回执。[可灵视频计费](https://kling.ai/document-api/pricing/base/video)

## 确认、提交、恢复

用户确认前只展示预览。以下以 `jobs/text.json` 为例，`REVIEW_ID` 为对应预览返回的编号。其他案例保留各自的原始参数。

```bash
python3 "$VIDEO" auth
# 仅缺少凭证或确认凭证失效时运行
python3 "$VIDEO" bind

python3 "$VIDEO" text-video --prompt-file shot.txt --aspect-ratio 9:16 --state jobs/text.json --submit-approved "$REVIEW_ID"
python3 "$VIDEO" collect --state jobs/text.json --wait 60 --output text-v1.mp4
```

生成超时、状态处理中或下载中断时，用原 state 再次 collect。创建结果不明确时用外部任务号核对原单。若用户在控制台核实过系统任务号，可使用 `collect --state jobs/text.json --task-id "$TASK_ID"`。作废尚未提交的预览可用 `cancel-review --state jobs/text.json`。这条命令只撤销本地预览。领取成片时优先保存本地副本，媒体链接有有效期。

## Skillstore 来源

安装包 `data.json` 固定 `channel=skillstore`。可灵绑定、账号检查、生成、查单请求的 User-Agent 均包含该渠道。宿主可识别时单独写入 `host`，例如 `kling-v4-video-prompt-optimizer/2.0.2 (host=cursor; channel=skillstore)`。无法识别宿主时仅带渠道。`DO_NOT_TRACK=1` 关闭两项来源标记。单纯下载尚未运行的次数应查看 Skillstore 平台统计。
