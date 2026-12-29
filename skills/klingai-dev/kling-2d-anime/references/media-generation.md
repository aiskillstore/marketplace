# 可灵 B 端操作说明

从包根目录运行，需 Python 3.9+。可由宿主设置 `KLING_API_KEY`；首次交互式账号绑定使用 Node.js 18+。国内区使用 `KLING_REGION=cn`，国际区使用 `sg`。凭证由用户的可灵账号提供。

```sh
python3 scripts/studio.py bind
python3 scripts/studio.py auth
```

## 为当前任务选择入口

| 产出 | 命令 | 输入与约束 |
| --- | --- | --- |
| 设定图、场景基准图、首帧 | `studio.py image` | Kling Image 4，2K。可重复传 `--reference`，最多 10 张。角色表和基准图默认 16:9，竖屏视频首帧选 9:16。 |
| 角色与场景联合参考 | `studio.py reference` | Kling 4.0 Omni。按提示词顺序重复传 `--ref image 文件`，引用为 r1、r2 等；也可传 `--ref video HTTPS地址`。角色表用于锁定身份，场景用单幅基准图。 |
| 首帧或首尾帧动画 | `studio.py frames` | 按预览选型的图生视频，传 `--first` 和可选的 `--last`，画幅取自边界帧。先核对两帧尺寸和构图。 |
| 无素材试镜 | `studio.py text-video` | 按预览选型的文生视频。指定 `--aspect-ratio`、时长与分辨率。 |
| 修改现有片段 | `studio.py edit` | Kling 4.0 Omni，`--source-url` 为可灵可读的 HTTPS 视频。明确要改变和保留的元素；用户确认后提交。 |
| 旁白、独立台词 | `media_tools.py tts` | 先用 `voices --language zh` 或 `en` 查音色，传 `--text-file`、`--voice-id`、`--language`。其他语言可沿用用户提供的录音。 |
| 配乐与拟音 | `media_tools.py music` 或 `video-bgm` | 前者根据不超过 200 字符的提示生成 3–10 秒短音频；后者需要 `--video-url` 和配乐提示词。长配乐可使用用户提供的授权音轨。 |

## 用角色图和场景图生成第一镜

每个任务固定一个独立的 state 路径。以下命令会保存预览，等待确认。末尾添加 `--dry-run` 可仅离线检查。5 秒是示例时长，视频任务可指定 3–30 整秒。使用 `--estimate` 填入已核对的账号预计消耗。720p 为本包的视频默认值。

```sh
python3 scripts/studio.py reference --ref image hero.png --ref image station.png --prompt-file shot01.txt --duration 5 --aspect-ratio 16:9 --resolution 720p --audio native --state jobs/shot01.json
```

向用户展示预览。获得针对这条任务的确认后，在同一命令末尾附加 `--submit-approved REVIEW_ID`，将占位词替换为本次预览编号。用户改稿或撤销时，用 `cancel-review --state jobs/shot01.json` 作废旧确认。任务提交后用原 state 查询：

```sh
python3 scripts/studio.py collect --state jobs/shot01.json --wait 60 --output shot01.mp4
```

处理音频时使用同一个音频入口完成预览、提交和查询，例如 `python3 scripts/media_tools.py collect --state jobs/voice01.json --output voice01.mp3`。各项素材独立确认和计费。同步声以实际生成结果为准；若需要静音交付，在时间线镜头上设置 `"mute": true`，再按需要添加配音。通过图像或视频提示词描述人物说话不能代替口型验收。
