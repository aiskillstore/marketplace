# 运行示例

从用户的工作目录执行。把 `SKILL_DIR` 设为本包实际目录，媒体和任务记录写到当前项目。以下是三阶段独立示例，按对话进展执行。准备和成片均允许复用用户已有素材。

## 开始前

```sh
cli="$SKILL_DIR/scripts/voiceover.py"
python3 "$cli" doctor
python3 "$cli" auth
# 缺少可用凭证时，打开命令返回的授权页面，并等待原命令完成
python3 "$cli" bind
```

可用环境变量 `KLING_FFMPEG_DIR` 指定 FFmpeg 和 FFprobe 的目录。默认从 PATH 查找，macOS 上也可复用已安装的可灵桌面媒体运行时。若未通过预检，先交口播稿并处理本地依赖。当前进程的 `KLING_API_KEY` 或设备绑定保存的同账号凭据可用，区域沿用可灵账号配置（cn / sg）。已有可用凭据时直接复用。

## 口播稿和真实试听

把已认可的纯文本保存为 `copy.txt`。根据商家和语种选用可灵 TTS 官方预设音色。下面是中文音色示例；英文示例可用 `--language en --voice-id oversea_male1`。更换音色须使用该语种的有效 TTS 音色 ID。先给用户展示本轮完整参数；试听自己的文案需要一次实际语音合成。原样重跑预检不会提交任务。

```sh
python3 "$cli" tts --text-file copy.txt --voice-id chuanmeizi_speech02 --language zh --speed 1 --state jobs/voice-01.json
# 确认后，在上面同一条命令末尾加 --submit
python3 "$cli" collect --state jobs/voice-01.json --output media/voice-01.mp3
python3 "$cli" measure --audio media/voice-01.mp3
```

公开 TTS 接口为 `POST /v1/audio/tts`。用原始响应中的 `data.task_result.audios[].url` 下载，使用本地音轨实长。下载中断可再次 collect。若 POST 后没有收到可用音频地址，保留记录，到原账号区域核实；没有确认原单结果前不要再提交。已有配音文件可直接从 measure 开始。

## 首帧和视频

本轮如需重做画幅或场景，把首帧提示写在 `frame.txt`，明确保留实拍中的外观和标识。图片接口为 `/image-generation/kling-4.0`。直接使用实拍时跳过图片任务，将下面的 `media/frame.png` 换成原图路径即可。图片和视频命令默认预检；确认后在对应命令末尾加 `--submit`。

```sh
python3 "$cli" image --photo product.jpg --prompt-file frame.txt --state jobs/frame-01.json
# 提交后再查询和下载
python3 "$cli" collect --state jobs/frame-01.json --wait 120 --output media/frame.png

python3 "$cli" video --frame media/frame.png --audio media/voice-01.mp3 --prompt-file motion.txt --resolution 1080p --state jobs/video-01.json
# 用户确认实际首帧和配音后提交，再下载
python3 "$cli" collect --state jobs/video-01.json --wait 120 --output media/picture.mp4
```

视频接口为 `/image-to-video/kling-4.0`。时长由本地配音向上取整，模型最小值 3 秒，本流程最大值 15 秒。画面以首帧为准，支持本地 JPEG/PNG。生视频请求仅含首帧、画面提示和视频参数。若仍在生成，用原记录继续 collect；创建响应丢失时使用同一记录按外部任务号查询。控制台核实原任务号后，也可用 `collect --task-id 系统任务号` 修复图片或视频记录。

## 本地交付

```sh
python3 "$cli" compose --video media/picture.mp4 --audio media/voice-01.mp3 --output deliver/product.mp4
python3 "$cli" srt --audio media/voice-01.mp3 --text-file copy.txt --output deliver/product.srt
```

合成器校验画幅、音视频轨和导出时长。源视频短于旁白时会提示更换足长画面。成片保留指定旁白，舍弃生成视频中可能已有的声音。SRT 是外置字幕，默认一条覆盖旁白全段；逐句字幕使用经核实的音频时间码。生成新版本时使用新的文件名，保留已确认的稿件、配音和任务记录。
