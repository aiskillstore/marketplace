# 运行首尾帧视频生成

在宿主任务目录运行命令，`SKILL_DIR` 指向已安装的本包绝对路径。输入、任务回执和视频放在任务目录；用同一个 Python 环境执行预览和提交。图片预检使用 Python 3.9+ 和 Pillow，提取审片证据还需要 FFmpeg、ffprobe。可在已有虚拟环境用 `python3 -m pip install Pillow` 准备图片解码依赖。已有 B 端凭证时，生成和查询只需要 Python。浏览器绑定需要 Node.js 18+。

## 准备两张图

本地 PNG/JPEG 可以直接传入。用户给 HTTPS 图片链接时，先用宿主的下载能力取回原始文件，再打开查看；若返回网页或链接已失效，向用户收取原图。保存后通过内容、尺寸、体积和 SHA-256 锁定定稿。两张图均必须能完整解码，短边至少 300 像素、宽高比 2:5 至 5:2，每张至多 30 MB。提交时由脚本将已审文件编码为 Base64。用户无须搭建图床。

## 预览、绑定、提交

由宿主看过两张图后，写一份 UTF-8 文件 `plan.json`，用户在对话里查看普通文字即可。根据具体图像填写三个字段，以下为闭盒到开盒的示例。

```json
{
  "reason": "盒底在两图里都贴住同一条桌沿，尾图的盖子在瓶身右上方，固定机位便于看清盒盖的移动。",
  "motion": "从 @start 闭盒起拍，一个连续镜头。0–1 秒固定机位，1–3 秒盒盖向画面右上方抬起并露出香水，3–4 秒减速，最后 1 秒停在 @end 的开盒构图。开盖时一声轻响，随后保留安静室内底噪。",
  "checks": [
    "盒底全程贴住同一条桌沿。",
    "盒盖向画面右上方打开。",
    "最后 1 秒商标正对镜头、清晰可读。"
  ]
}
```

`reason` 记录两图中看得到的依据和推荐拍法。`motion` 写完整的动作、运镜、节奏和声音。`checks` 按用户验收时要看的顺序列出本条的具体要求。脚本将 `motion` 和 `checks` 合成实际发送的提示词，选法理由、预览编号和完整方案保存在本地。

```bash
CLIENT="$SKILL_DIR/scripts/transition.py"
python3 "$CLIENT" frames --first start.png --last end.jpg --plan-file plan.json --duration 5 --resolution 1080p --state jobs/reveal-v1.json
```

输出包含素材尺寸、角色、指纹、方案、提示词全文和 `review_id`。仅本地预检可追加 `--dry-run`。展示预览并等待用户同意。取消时用 `cancel-review --state jobs/reveal-v1.json`。2.0.3 的纯文本提示词仍可用 `--prompt-file prompt.txt --dry-run` 检查素材，继续生成时将原提示词写入 `motion`，补齐选法理由与验收要求并获取新预览。

按需执行 `python3 "$CLIENT" auth` 检查共享账号状态。若为 `missing` 或 `rejected`，用 `python3 "$CLIENT" bind` 发起可灵官方浏览器授权；保持进程运行并将它给出的官方授权链接转给用户。若为 `unknown`，核对当前区域和网络。可直接复用宿主提供的 `KLING_API_KEY` 或可灵共享凭证；不要让用户在聊天中粘贴密钥。区域沿用账号设置，允许 `KLING_REGION=cn` 或 `sg`。

用户确认后，由宿主将对应 `review_id` 代入同一条命令。每项任务使用一个 state 文件。图片、参数、选法理由、动作或任一验收要求有变化时，须更新预览。提交前会将这版方案与两张原图的指纹一起写入任务记录，可据此审片或恢复查单。

```bash
python3 "$CLIENT" frames --first start.png --last end.jpg --plan-file plan.json --duration 5 --resolution 1080p --state jobs/reveal-v1.json --submit-approved "$REVIEW_ID"
python3 "$CLIENT" collect --state jobs/reveal-v1.json --wait 60 --output transition.mp4
```

请求发往所选地区可灵官方域名的 `POST /image-to-video/kling-4.0`。一个 `contents` 数组承载 `prompt`、`first_frame`（ID 为 `start`）、`last_frame`（ID 为 `end`）；`settings` 仅发送整数秒数和清晰度。服务支持 3–30 秒及 720p、1080p、4k。输出画幅沿用首帧。声音需求写入提示词，生成后试听；如需严格无音轨的交付，可在本地无损移除音轨，保留原片，再查交付文件。

脚本在可能扣费的请求前保存外部任务号，查询使用 `GET /tasks`。状态为 `submitted`、`processing`、`not_yet_visible` 或 `submission_unknown` 时，稍后再调用同一条 collect。提交响应丢失会按外部号查原单；如接口无法回显匹配关系，先在控制台核实系统任务号，再用 `collect --state 原记录 --task-id 已核实的编号`。失败时记录原单原因；重新生成是新任务。下载临时失败可继续查原单，已下载的结果可直接复用。

## 从交付文件提取审片证据

```bash
python3 "$SKILL_DIR/scripts/inspect_video.py" --video transition.mp4 --first start.png --last end.jpg --state jobs/reveal-v1.json --out review-v1
```

也可用 `FFMPEG_BIN` 和 `FFPROBE_BIN` 指定两个可执行文件。脚本对照提交记录检查两张定稿图的内容指纹，输出原图与实际帧的 `endpoints.jpg`、含边界在内最多 5 张 PNG 和 `evidence.json`。实际尾帧来自视频流最后一张解码画面，取样列表带帧序号和时间戳。媒体信息含实测容器时长、可取得的视频流时长以及音轨列表。

交付本次生成任务时务必传对应的 `--state`。审片文件的 `approved_plan` 取自提交记录；`check_results` 中的每条 `criterion` 均来自当时确认的要求，初始状态为“未核验”。看图、播放、试听后，宿主按原顺序在该文件中填写每一项的 `status`（通过 / 存在偏差 / 未核验）和 `observation`（画面或声音事实及其时段，或未核验的原因），并更新 `visual_review` 和 `audio_review`。将同一组结论交给用户。旧回执或独立审片没有方案时，专项清单为空，可继续通用核验。

用户要求纯静音交付时，可先运行以下本地命令，再对 `transition-silent.mp4` 执行同一验收命令，选一个新证据目录。

```bash
ffmpeg -nostdin -n -i transition.mp4 -map 0:V:0 -c:v copy -an -movflags +faststart transition-silent.mp4
```

接口约定见[可灵 4.0 使用指南](https://kling.ai/document-api/api/usage-guide/kling-4-0)。

## Skillstore 渠道标识

本包的分发渠道为 `skillstore`。可灵账号绑定、账号检查、视频生成和查单请求通过 User-Agent 携带 `channel=skillstore`。可识别宿主时另带 `host`，例如 `kling-first-last-frame-video/2.0.4 (host=cursor; channel=skillstore)`。设置 `DO_NOT_TRACK=1` 可关闭渠道和宿主标记。
