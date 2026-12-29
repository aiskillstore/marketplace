# 从选题到竖屏成片

在新的用户项目目录下工作，`SKILL_DIR` 指向解压后含 SKILL.md 的目录。以下命令按制作进展选择执行。把用户素材、生成文件和任务记录放在项目目录。Python 3.9+，生成最终视频另需 FFmpeg、FFprobe。设备授权用 Node.js 18+。

```sh
cli="$SKILL_DIR/scripts/voiceover.py"
python3 "$cli" doctor
```

只写稿时不需要运行任何命令。制作时先确认账号区域，`KLING_REGION=cn` 或 `sg`。可复用设备授权凭据或由宿主安全注入的 `KLING_API_KEY`。运行 `python3 "$cli" auth` 检查，缺少凭据时运行 `python3 "$cli" bind`，在可灵页面完成绑定。可用 `KLING_FFMPEG_DIR` 指定同时含 ffmpeg、ffprobe 的目录。

## 1. 选定一张首帧

**无图时**准备 `a.txt`、`b.txt`、`c.txt` 三份完整画面提示词。下面的第一条命令只预览，可重复执行；同一项目内的 A/B/C 从各自的记录恢复。只做离线预检可加 `--dry-run`。每张需说明适用报价和来源，可加 `--estimate`；如使用该参数，提交时也须保留同一内容。

```sh
python3 "$cli" samples --project . --prompts a.txt b.txt c.txt
# 用户确认列明的任务后才执行。A/B/C 分别使用对应提示词、state 和 review_id。
python3 "$cli" image --prompt-file a.txt --state jobs/sample-A.json --submit-approved "$REVIEW_A"
python3 "$cli" collect --state jobs/sample-A.json --wait 120 --output media/A.png
# 同法生成并收取已批准的 B 和 C，再给用户展示三张真实图片。
# 只有用户明确选择 B 时，才执行下面的选图操作。
python3 "$cli" choose --project . --sample B
```

**有图时**优先本地复用清楚、比例合适的实拍。若变更画幅，先展示本地裁切或补边预览。需要模型加工时，使用 `image --photo 原图 --prompt-file 提示词 --state 独立记录`，审批和收取结果后再选用。

```sh
python3 "$cli" choose --project . --photo product-vertical.jpg
```

两条路径都生成 `selection.json`，绑定文件内容与选择。用户换选时重新执行 choose。提交视频时传同一份选择文件，脚本会校验当前选择及图片内容。

## 2. 试听并测量口播

根据用户最终选中的画面写 `copy.txt`。语种和音色以账号实际支持为准。先展示完整朗读文本、语言、语速和音色。默认生成本地确认单，得到明确同意后在同一条命令末尾加 `--submit-approved 实际的review_id`。

```sh
python3 "$cli" tts --text-file copy.txt --voice-id chuanmeizi_speech02 --language zh --speed 1 --state jobs/voice.json
python3 "$cli" collect --state jobs/voice.json --output media/voice.mp3
python3 "$cli" measure --audio media/voice.mp3
```

图片接口为 `POST /image-generation/kling-4.0`；TTS 为 `POST /v1/audio/tts`。TTS 使用原响应中的音频地址，如响应中没有可下载音频，保留记录并核对原单。超出 15 秒的配音先缩稿、试听。用户提供了已认可的旁白时直接 measure，省略 TTS。

## 3. 用已确认的首帧和真实旁白做视频

把连续动作和机位变化写到 `motion.txt`。给用户预览首帧和配音；视频生成仅把首帧和运动提示词发送到 `POST /image-to-video/kling-4.0`，旁白参与本地时长计算与最终合成。下例使用 1080p，可改为 720p。图片预览与视频预览分别获批。

```sh
python3 "$cli" video --selection selection.json --audio media/voice.mp3 --prompt-file motion.txt --resolution 1080p --state jobs/video.json
# 获得视频单独授权后，在同一条命令末尾加 --submit-approved 实际的review_id
python3 "$cli" collect --state jobs/video.json --wait 120 --output media/visual.mp4
python3 "$cli" compose --video media/visual.mp4 --audio media/voice.mp3 --output deliver/final.mp4
```

等待超时只需用同一个 state 继续 collect。图像和视频走可灵的 `GET /tasks`，提交响应丢失时用原外部任务号恢复。已在控制台核实系统任务号时可加 `--task-id 编号`。已交付文件使用新文件名存放改版。生成视频按实际确认的输出秒数和分辨率列预估，实扣使用服务端回执或对应账号账单。 [可灵视频计费说明](https://kling.ai/document-api/pricing/base/video)

## 4. 按需交付音乐和字幕

```sh
python3 "$cli" music --audio media/voice.mp3 --output deliver/music.wav
python3 "$cli" compose --video media/visual.mp4 --audio media/voice.mp3 --music deliver/music.wav --output deliver/with-music.mp4
python3 "$cli" srt --audio media/voice.mp3 --text-file copy.txt --output deliver/voice.srt
```

`--music` 也可接用户有权使用的本地音轨。上述三个操作不调用云端。字幕默认是一条覆盖实际旁白时长的字幕。另有基于试听校准的逐句时间码时，在 srt 命令添加 `--cues 已校准.json`。文件为对象数组，例如 `[{"start":0.2,"end":1.8,"text":"想自己冲一杯咖啡？"}, ...]`；每项单位为秒，句子合起来须与 copy.txt 一致。没有逐句校准时只交全段版。

## 5. 对账与联调

`review_id` 由本地客户端生成并核验，每个付费 HTTP POST 独立一份。审核通过后，把确认单号与服务端返回的任务号一起写入 state。用 `collect --state jobs/video.json` 可只查结果与用量；加 `--output` 才下载。合成和下载不创建模型任务。服务端回执以原值保留：图像或视频可返回 `usage`、`billing[]`，逐行区分现金、资源包与币种；TTS 可返回 `final_unit_deduction`、`final_balance_deduction.quota`、`list_price`。缺字段表示未返回，数值 0 则保留 0。别把预计金额、标价或账号总余额写成本次实扣。有预算上限但无适用报价时，停在预览。

[可灵图像生成文档](https://kling.ai/document-api/api/image/4-0/image-generation) · [可灵 TTS 文档](https://kling.ai/document-api/api/video/avatar/text-to-speech) · [可灵公开价目](https://kling.ai/dev/pricing)

可用随包的 [手冲体验试跑程序](../examples/handbrew.py) 联调。在用户项目目录运行 `python3 "$SKILL_DIR/examples/handbrew.py"` 仅生成三个本地报价预览。在可联网的终端加 `--live`，按提示逐步确认三张样图、试听和视频；每个阶段都会先展示新任务的完整内容。中断后在原项目重跑，按已有任务号恢复。
