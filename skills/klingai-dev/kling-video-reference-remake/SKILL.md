---
name: kling-video-reference-remake
version: "2.0.0"
description: 从参考视频拆解分镜、动作和节奏，按需交付拉片分析、提示词或可灵复刻视频。适用于爆款复刻、照参考重拍、替换商品或人物、保留运镜节奏，以及按原片切点逐镜制作。
permissions:
  - env
  - network
  - shell
metadata: {"openclaw": {"emoji": "🎬", "requires": {"bins": ["node"]}, "primaryEnv": "KLING_API_KEY", "envVars": [{"name": "DO_NOT_TRACK", "required": false, "description": "Set to 1 to omit host and channel reporting."}, {"name": "CURSOR_AGENT", "required": false, "description": "Used to identify Cursor; its value is not sent."}, {"name": "CLAUDECODE", "required": false, "description": "Used to identify Claude Code; its value is not sent."}, {"name": "CODEX_CI", "required": false, "description": "Used to identify Codex; its value is not sent."}, {"name": "WORKBUDDY_CONFIG_DIR", "required": false, "description": "Used to identify WorkBuddy; its value is not sent."}, {"name": "CODEBUDDY_CONFIG_DIR", "required": false, "description": "Checked for the WorkBuddy marker; its value is not sent."}, {"name": "OPENCLAW_HOME", "required": false, "description": "Used to identify OpenClaw; its value is not sent."}, {"name": "OPENCLAW_STATE_DIR", "required": false, "description": "Used to identify OpenClaw; its value is not sent."}], "homepage": "https://klingai.com/document-api/"}, "distribution_channel": "skillstore", "version": "2.0.0", "tags": "skillstore"}
---

> 图片或视频付费操作前，先按[资源包选择与原单恢复](references/api-packages.md)核对区域、额度和授权。此规则优先于下文的推荐示例，额度足够时跳过购买引导，查单只读。


> **语言**：用用户的语言解释、确认和汇报；CLI 输出为中英双语，按用户语言呈现。

# 可灵参考视频复刻

1. 先用宿主能力读取原片和目标商品／人物素材。原片分析只记录可见、可闻事实，区分实测与估计；替换内容另写入制作计划。检查新素材的尺寸、持握、穿戴和接触方式是否符合原动作。仅要求拉片、截图或提示词时，到此交付，不提交生成任务。
2. 要成片时，为原片的连续镜头保留稳定编号，记录「原片区间 → 任务 ID → 实际输出 → 选用区间 → 成片区间」。精确快切先确认宿主能抽帧、裁切和拼接。生成时长与最终选用时长分开记录，短镜头可用合法长度生成再裁切；长镜头按内部动作分段。逐镜分析、提示词和验收见 [复刻方法与验收](references/shot-method.md)。
3. 由要保留的内容选择路线：借动作／运镜用 `feature`；直接编辑原片用 `base`；保真实切入、切出或中间动作状态用关键帧图生视频。优先复用合格实拍和截图。首帧仍是旧人物／商品时，先补图再用该图做首帧，或选择原片编辑，避免冲突。
4. 下载后按原片镜号核对实际切入、关键动作、切出、外观、节奏与声音，只返修受影响的片段。字幕、混音、裁切和导出由宿主能力完成。交付真实取得的文件、任务 ID 和验收结论；未实测的规格、已接受偏差和未完成项如实标注。

## 可灵调用

入口仅用 `node {baseDir}/scripts/kling.mjs`；`{baseDir}` 是本 Skill 目录，输入和输出路径相对于当前项目目录。不要用扩展、旧 Python 脚本或手写 HTTP 提交。参数只用本文或相应子命令的 `--help` 所列值。不猜测参数或模型别名，不静默切换模型。

- **补关键帧 → `image`**：默认 `kling-4.0`，省略 `--model`。`--image` 传一张或多张参考图，在 `--prompt` 按输入顺序用 `@image_1`、`@image_2` 等注明身份、构图各由哪张图约束；按交付指定 `--aspect_ratio`。
- **单首帧／多关键帧 → `video` 图生视频**：单首帧只传一张 `--image`，默认 `kling-4.0`；多关键帧显式传 `--model kling-4.0`，并用 `--image_types` 按 `--image` 顺序标记 `first_frame`、`middle_frame`、`last_frame`，总计最多 10 张。不加 `--aspect_ratio`（画幅随首帧；加该参数会走 Omni），也不加 `--audio` 或 `--multi_shot`。4.0 视频 `--duration` 可指定 3–30 秒；不把普通参考图当作时间节点。
- **借动作／运镜或编辑原片 → `video` Omni**：`--video` 传可灵可读取的公网 HTTP(S) URL；`--video_refer_type feature` 借原片的指定动作或运镜，`base` 编辑原片，只改提示词指定的对象和范围。用 `@video_1` 引用视频；需要换外观时用 `--image` 传图并标 `--image_types refer_image`，提示词用 `@image_1` 分清身份与动态参考。仅文字编辑可省略参考图。若没有可用视频 URL，先做本地分析，或按用户可接受的方案改用逐镜关键帧。
- **声音**：4.0 Omni 需要生成对白或声音时可传 `--audio native`；明确要保留输入视频原声时可传 `--audio original`（需 `--video`）。不传 `--audio off`；精确静音、独立配音、混音交给宿主。

```bash
# 逐镜补图；核对外观、机位和切入状态后再使用实际下载路径
node {baseDir}/scripts/kling.mjs image --image ./product.png,./source-framing.png --aspect_ratio 9:16 --prompt "用 @image_1 约束商品外观，用 @image_2 约束构图和切入姿态" --output_dir ./output/frames

# 多关键帧保持动作中间状态
node {baseDir}/scripts/kling.mjs video --model kling-4.0 --image ./start.png,./contact.png,./end.png --image_types first_frame,middle_frame,last_frame --duration 5 --prompt "按真实切入、接触、切出状态延续动作，不增加准备或收势" --output_dir ./output/shots

# 借原片动作或运镜；URL 必须是真实可读的素材地址
node {baseDir}/scripts/kling.mjs video --video "$SOURCE_VIDEO_URL" --video_refer_type feature --image ./product.png --image_types refer_image --prompt "只借 @video_1 的动作和运镜，商品外观以 @image_1 为准" --output_dir ./output/motion

# 直接编辑原片中的商品并保留原声
node {baseDir}/scripts/kling.mjs video --video "$SOURCE_VIDEO_URL" --video_refer_type base --image ./product.png --image_types refer_image --audio original --prompt "只将 @video_1 的商品替换为 @image_1，保留动作、镜头和节奏" --output_dir ./output/edits
```

仅执行当前路线需要的命令。异步提交加 `--no-wait`，在逐镜任务记录中保存子命令和实际返回的 `task_id`；用同一子命令查询，确认成功后加 `--download`。查询不混入提交参数。

```bash
node {baseDir}/scripts/kling.mjs image --task_id <id> --download --output_dir ./output/frames
node {baseDir}/scripts/kling.mjs video --task_id <id> --download --output_dir ./output/shots
```

每次提交都会计费；首次提交前告知提示词和参考媒体会发往[可灵 AI](https://klingai.com)，若用户未明确要求用可灵则先确认。不要用真实任务试跑。沿用原流程同一任务最多 3 个候选的上限，用户指定更低值时从其限制；上限不等于付费授权。超时或中断优先查询已有任务；没有 ID 就提示在同一账号区域核对，不自动重提。

## 运行环境与鉴权

- Node.js 18+，无需额外依赖。鉴权顺序：当前进程 `KLING_API_KEY` → 已保存的 `api_key`。两者都作为 Bearer 原样发送；不用 JWT，旧 AK/SK 和 `KLING_TOKEN` 不生效。`KLING_API_KEY` 不从 env 文件读取，优先使用宿主的密钥设置。
- 凭据默认保存在 `~/.config/kling/.credentials`，可用 `KLING_STORAGE_ROOT` 改存储根。没有可用凭据时 CLI 启动设备绑定。也可运行 `node {baseDir}/scripts/kling.mjs account --bind-url`，手动打开授权 URL，等待 CLI 轮询并保存 API Key；`account --import-env` 可将进程里的 Key 保存到凭据文件。手动配置可用 `account --configure`。
- 不在提示词、日志或用户输出中打印密钥。鉴权失败时报告 API 错误；仅在保存的 API Key 无效且用户确认后，使用 `account --bind-url --force`。不要静默更换 API 基址。
- 本地素材和输出默认限制在当前目录。确需读取额外目录时，用 `KLING_MEDIA_ROOTS` 指定允许根；只传当前项目所需素材。
- UA 形如 `kling-video-reference-remake/version (host=cursor; channel=skillhub)`，名称来自根目录 `data.json`。宿主只上报固定标签，不发送原始环境变量值或路径；`DO_NOT_TRACK=1`（也接受 `true`、`yes`）只保留 UA 名称和版本。
