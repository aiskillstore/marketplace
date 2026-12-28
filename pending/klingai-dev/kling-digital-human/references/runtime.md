# 可灵 B 端执行与查单

命令在包根目录执行。使用 Python 3.9+，首次浏览器绑定需 Node.js 18+。所有示例路径均要替换为本次真实文件。正式工作目录建议放在包外，每个任务使用不同的 state 文件，不把回执、密钥或签名链接打包。授权素材只在批准提交后发送至对应区域的可灵接口。

## 账号与环境

- `python3 scripts/studio.py auth` 只读检查。可用本机绑定凭据或宿主安全注入的 KLING_API_KEY。KLING_REGION 为 cn 或 sg。缺少凭据时用 `python3 scripts/studio.py bind`。unknown 表示未确认，核对网络与区域，不能据此判定密钥无效。
- 正常请求标注包名、版本和 channel=skillstore，有可识别宿主时带 host。DO_NOT_TRACK=1 可关闭来源信息。
- 无账号先加 `--dry-run` 做离线检查，不生成确认号。实际预览需有本地凭据。预览和报价均不会发起生成。

## 选音色、核价与试听

列出预设并按语种匹配 ID。声音名称仅供选择，当前套餐可用性依服务端而定。自定义台词试听会合成一段真实语音，按次计费。每次最多 1000 字符，语速 0.8–2.0，最多一位小数。长稿先分段。

```bash
python3 scripts/media_tools.py voices --language zh
python3 scripts/media_tools.py quote --seconds 15 12 --tts-count 2 --mode std
python3 scripts/media_tools.py tts --text-file narration.txt --language zh --voice-id girlfriend_2_speech02 --speed 1.0 --plan-video std --target-seconds 15 --image portrait.png --state work/tts-01.json
```

只合成音频时去掉 --plan-video、--target-seconds、--image。若未指定目标秒数，计划视频时按文本和语速粗估。人像只用于本地预检，不送入 TTS。先核对预览中的完整 request、order_estimate 和 current_charge_estimate。planned_tasks 顶层是本次提交数，order_estimate 中为整单计划。

用户明确批准当前预览后，仅给原命令追加 `--submit-approved REVIEW_ID`，用该次预览返回的 review_id 替换占位。不要把确认号发给用户要求其手动填入。每次提交都需同样操作。放弃待确认的任务用 `python3 scripts/media_tools.py cancel-review --state work/tts-01.json`，不能撤回已提交任务。

```bash
python3 scripts/media_tools.py collect --state work/tts-01.json --output work/preview-01.mp3
python3 scripts/media_tools.py avatar --image portrait.png --tts-state work/tts-01.json --mode std --performance course --state work/avatar-01.json
```

取回真实音频交付试听后再准备第二条命令。用回执的音频 ID 和时长，补充实际配音扣量，重新确认视频费用。--performance 可选 natural、product、course、news、welcome，或换成 --prompt-file performance.txt（纯表演提示，最多 2500 字符）。不同时传两者。

## 原声直出与回收

```bash
python3 scripts/media_tools.py avatar --image portrait.png --audio-file speech.m4a --mode std --performance welcome --state work/original-01.json
python3 scripts/media_tools.py avatar --image portrait.png --audio-url https://example.org/speech.mp3 --audio-seconds 8 --mode pro --prompt-file performance.txt --state work/url-01.json
python3 scripts/media_tools.py collect --state work/original-01.json --wait 60 --output work/presenter.mp4
```

前两条是独立预览示例，按素材二选一。最后一条仅在原声任务确认并提交后运行。已知原账号近 30 天的音频 ID 时，可用 --audio-id 代替 --audio-url，同样提供真实时长。远程链接需 HTTPS 且可访问，预览不下载远程素材，需自行核实格式、时长、画幅和授权。在签名有效期内提交。

- 人像为 PNG/JPEG，最大 10 MB，宽高均至少 300 像素，比例 1:2.5 至 2.5:1。沿用原构图，预览比例是输入比例。
- 录音为 MP3/WAV/M4A/AAC，最大 5 MB，2–300 秒。标准 PCM WAV 和连续 ADTS AAC 直接测时，其他音频依赖 ffprobe 或 macOS 自带 afinfo。自动测时的输入不接受手填时长。本地文件直接用 Base64 提交给可灵，不经过图床。
- [TTS](https://kling.ai/document-api/api/video/avatar/text-to-speech) 使用 POST /v1/audio/tts。[Avatar](https://kling.ai/document-api/api/video/avatar) 使用 POST /v1/videos/avatar/image2video。后者以 audio_id 或 sound_file 二选一提供声音。
- 取件时省略 --output 返回可播放链接，指定则下载到未占用路径。及时保存，签名链接不要公开。只有返回真实文件或链接才可说明已交付。

## 中断与失败

- Avatar 回执状态不明时用同一 state 继续 collect，按原任务号或外部任务号 GET 查询。--wait 控制轮询等待窗口（0–600 秒，默认只查一次）。处理中的任务需要稍后续查，不要另建任务。下载失败同样从原单取件。
- TTS 优先使用同步回执。若状态为 submitted、processing 或提交超时，未核实独立查询接口，禁止循环提交。用原账号查验任务与账单。已有任务号且取得可核实的原始成功响应 JSON，可执行 `python3 scripts/media_tools.py collect --state work/tts-01.json --tts-receipt verified.json --output work/preview-01.mp3`。仅导入可信回执，脚本检查账号指纹、区域、任务号与结果结构，不校验签名。无任务号时不自动补单或标记成功。
- 服务端拒绝或生成失败时，保留错误、任务号与请求号。先排查原因。修正后需新记录和新确认，已通过音频可复用。
