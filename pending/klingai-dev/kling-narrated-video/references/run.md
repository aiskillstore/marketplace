# 多场景解说执行

## 环境与项目

`SKILL_DIR` 为解压后含 SKILL.md 的目录，工作目录是用户项目。所有项目里的相对路径相对于 `project.json`，任务记录的 `--state` 相对于当前工作目录。只做文稿不运行命令。生成前核实模型及报价，默认模型为可灵 4.0；支持的参数见下方官方文档。

```sh
cli="$SKILL_DIR/scripts/story.py"
python3 "$cli" doctor
python3 "$cli" auth
# 仅在需要绑定时执行，由用户在可灵页面完成授权。
python3 "$cli" bind
```

支持 `KLING_REGION=cn` 或 `sg`，可复用共享设备凭据或宿主安全注入的 `KLING_API_KEY`。`KLING_FFMPEG_DIR` 可指定 FFmpeg、FFprobe 所在目录。不要输出密钥或打包凭据。

项目结构示例（先创建计划；各文件在对应阶段取得后填入，不使用示例路径冒充素材）：

```json
{
  "title": "苏轼与张怀民夜游承天寺",
  "mode": "dynamic",
  "aspect_ratio": "16:9",
  "subjects": [
    {"id": "su", "file": "refs/su.png", "features": "已确认的面容、发型、灰色宋代衣袍"},
    {"id": "zhang", "file": "refs/zhang.png", "features": "已确认的面容、发型、深蓝衣袍"}
  ],
  "shots": [
    {"id": "S01", "subjects": ["su"], "frame": "frames/S01.png",
     "prompt_file": "prompts/S01-motion.txt", "audio": "audio/S01.wav",
     "video": "video/S01.mp4", "video_state": "jobs/S01-video.json"},
    {"id": "S02", "subjects": ["su", "zhang"], "frame": "frames/S02.png",
     "prompt_file": "prompts/S02-motion.txt", "audio": "audio/S02.wav",
     "video": "video/S02.mp4", "video_state": "jobs/S02-video.json"}
  ]
}
```

按内容继续增加镜头。`subjects` 也可以是核心物件或图解样式，不能因无人而省略。`end_frame` 可选，指定时也纳入审图与视频绑定。模式 `stills` 使用静帧和配音，省略 `video`、`video_state`；不是动画。

## 1. 外观图与确认

复用已适用参考，缺少时分别制作实际外观图。提示词文件使用 UTF-8；需图像参考时追加 `--references 文件1 文件2`，提示词按传入顺序引用 `@ref1`、`@ref2`。

```sh
python3 "$cli" image --kind appearance --prompt-file prompts/su.txt --aspect-ratio 16:9 --state jobs/su-image.json --estimate '本次适用报价、参考输入费及来源'
```

默认只生成本地确认单。`--dry-run` 是纯离线预检，不生成可提交确认单。用户批准实际内容与费用后，在同一命令追加 `--submit-approved 本次review_id`；其他参数必须一致。先绑定账号再做用于提交的预览，否则凭据变化会使旧确认单失效。

```sh
python3 "$cli" collect --state jobs/su-image.json --output refs/su.png
# 展示所有真实外观图并收到明确同意后，才记录确认。
python3 "$cli" approve --project project.json --stage appearance --evidence '用户实际确认原话或消息定位'
```

外观可逐个准备、集中确认；已有外观图也按相同方式登记，无需模型调用。

## 2. 逐镜关键帧与确认

```sh
python3 "$cli" image --kind keyframe --project project.json --shot S01 --prompt-file prompts/S01-frame.txt --state jobs/S01-image.json --estimate '本轮报价及来源'
# 确认该项费用后，以相同参数加 --submit-approved 本次review_id 提交。
python3 "$cli" collect --state jobs/S01-image.json --output frames/S01.png
```

`keyframe` 自动核验并绑定本镜 `subjects` 的实际外观图，顺序以项目主体列表为准，参考 ID 为 `ref1`、`ref2` 等。完整预览展示引用映射；其他风格参考可用 `--references` 追加，不能超过十张。将动作提示写入 `prompt_file`，再展示真实关键帧、对应旁白与动作。

```sh
# 收到用户审图确认后；不传 --shots 时确认全片，部分确认只列批准的镜号。
python3 "$cli" approve --project project.json --stage frames --shots S01 S02 --evidence '用户实际确认原话或消息定位'
```

外观图、特征、首尾帧、动作提示变化会使受影响镜头确认失效。一次确认多镜不等于同意所有视频费用。确认记录保存于项目旁的 `project.approvals.json`，不能手写假确认来绕过用户。

## 3. 逐段旁白与视频

按完整语义拆段，保证同一叙述者音色、语言和语速连续。音色 ID 取自该账号实际支持的官方目录，不凭空填写。TTS 单次最多 1000 字符；动态单镜音频不得超过 30 秒。

```sh
python3 "$cli" tts --text-file narration/S01.txt --voice-id "$VOICE_ID" --language zh --speed 1 --state jobs/S01-tts.json --estimate '本次字符数对应报价及来源'
# 用户同意后加 --submit-approved 本次review_id，取回真实配音并试听。
python3 "$cli" collect --state jobs/S01-tts.json --output audio/S01.wav
python3 "$cli" measure --audio audio/S01.wav
python3 "$cli" video --project project.json --shot S01 --state jobs/S01-video.json --resolution 1080p --estimate '本次秒数及分辨率对应报价及来源'
# 展示首帧、可播放旁白和完整运动提示；本镜视频获批后，以相同参数追加确认 ID。
python3 "$cli" collect --state jobs/S01-video.json --output video/S01.mp4 --wait 30
```

视频实传本镜首帧／尾帧、运动提示；旁白留在本地用于定时与合成，不要求模型再朗读。一个镜头一个 `state`；重新生成使用新的版本文件名与任务记录，更新项目对应路径，保留旧版供回看。配音可能返回 MP3 等编码，保存时按真实编码选扩展名并同步项目路径，不把改扩展名当转码。改变已批准的配音文件或费用，会使视频确认单失效。单镜超过 30 秒先拆镜，不自动加速。片段收齐后可累计成 45 秒、60 秒或其他约定长度的故事。

任务结果未知或等待超时，用同一 `collect` 续查；不重新 POST。图像和视频按原任务／外部任务号恢复，必要时用经控制台核实的 `--task-id`。TTS 回执丢失需核对原单，不伪造可轮询路径。

## 4. 合成与交付

```sh
python3 "$cli" assemble --project project.json --output deliver/story.mp4
# 用户需要配乐时，才使用下面的版本。
python3 "$cli" assemble --project project.json --music music/licensed.wav --output deliver/story-with-music.mp4
```

本地按项目 `shots` 顺序归一化尺寸、帧率与音频格式并拼接。只保留确认旁白；默认不保留模型生成的音轨。静帧模式复用批准图片，持续时间跟随每段真实配音。命令返回按视频帧网格计算的剪辑段起止、各段实测旁白长度，以及成片音视频轨的实测总长。保存输出 JSON 追溯编排；其中段起止是剪辑计划，编码可能带来毫秒级偏移，不能直接宣称为精准语音时间轴。逐句字幕还须对最终文件复核。

连续旁白若已可靠分段，务必保存切点来源，核对分段没有丢字、重叠或漏空白。未可靠对齐的连续全文不能直接按分镜字数均分。合成有一个帧以内的段尾取整，字幕需包含实际偏移。

字幕可对实际完整旁白文件调用 `srt --audio 完整音频 --text-file 全文 --output 字幕.srt`，默认一条覆盖全段；`--cues` 接受经过核准的 `[{"start":0.2,"end":1.8,"text":"实际朗读句子"}]`，不自动生成逐句时间。使用最终 MP4 的音轨提取文件时注意音频时长和整片一致；只有分段配音时先根据返回的真实段偏移整理字幕。烧录字幕需额外编辑步骤，本包不宣称自动支持。

每项 `collect` 返回服务端用量和扣费原值。汇总所有图片（含输入参考）、TTS、视频任务，区分预估与实扣，不把本地编辑计作模型调用。缺失字段标为未返回；`DO_NOT_TRACK=1` 可关闭渠道／宿主附加标记，不影响生成。

## 官方参考

- [Kling Image 4.0](https://kling.ai/document-api/api/image/4-0/image-generation)
- [Kling 4.0 视频说明](https://kling.ai/document-api/api/usage-guide/kling-4-0)
- [TTS](https://kling.ai/document-api/api/video/avatar/text-to-speech)
- [计费](https://kling.ai/dev/pricing)

参考核对日期：2026-12-08。模型限制和报价以所选账号及当前官方文档为准；本包接口适配范围以实际 CLI 为准。
