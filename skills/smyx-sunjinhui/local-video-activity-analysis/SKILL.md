---
name: local-video-activity-analysis
description: Find brightness and visible image changes in an authorized local clip for timestamped playback review.
  | 在授权本地视频中定位画面变亮、变暗和画面变化，按时间回看片段。
version: "1.0.6"
displayName: Local Video Activity Analysis | 本地视频亮度与画面变化
license: MIT-0
metadata:
  processing-mode: signed-openapi-review
  retention-policy: default-discard-one-month-max
  openclaw:
    requires:
      env:
      - SMYX_OPENAPI_ACCESS_KEY
      - SMYX_OPENAPI_SECRET_KEY
    primaryEnv: SMYX_OPENAPI_SECRET_KEY
---
# Local Video Activity Analysis | 本地视频画面变化分析

## 首次试用 | First run

在解压目录使用 Python 3.11+，运行 python3 -IB start.py --lang zh。Windows 可用 Start.cmd，macOS 可用 Start.command，Linux 可用 sh start.sh。通用测试素材，仅检查文件格式和尺寸或时长，不执行模型分析。样例不需要账号，不占额度。每位用户有 10 次免费额度。用前请核对 OpenAPI 账号余额和数据范围，超出免费额度按账号规则计费。

Run python3 -IB start.py --lang en from the extracted folder with Python 3.11+. On Windows use Start.cmd, on macOS Start.command and on Linux sh start.sh. Generic test media. Check format and dimensions or duration only. No model inference. The included example needs no account and uses no credits. Each user gets 10 free uses. Check your OpenAPI balance and the data to be sent before each run. Account rates apply after the free allowance.

试用指令示例 · 帮我试用「本地视频亮度与画面变化」。只运行随包样例并用中文解释结果和限制。需要我的文件、安装依赖或使用云额度前，逐项征得我的同意。

Example request · Try Local Video Activity Analysis using only its bundled example. Explain the result and its limits in English. Ask me first before opening my files, installing anything or using cloud credits.

正式使用前运行 python3 start.py --check。需要安装依赖时，经同意后运行 python3 start.py --setup。仅在本次明确授权后使用 python3 start.py --run，逐项核对参数、文件及云端用量。请勿在聊天中提供密钥。

Before live use, check dependencies with python3 start.py --check. Install them only with permission via python3 start.py --setup. Use python3 start.py --run interactively and confirm parameters, file access and cloud use each time. Keep secrets out of chat.


## 生命涌现付费云复核 | Paid cloud review

新版在本机提取证据，由生命涌现公司的模型生成复核结果。请使用已开通的生命涌现 OpenAPI 账号，在命令环境中配置 `SMYX_OPENAPI_ACCESS_KEY` 和 `SMYX_OPENAPI_SECRET_KEY`。每次成功生成复核结果扣减 1 个账号分析额度。开始前向用户说明这次会发送筛选后的测量值和状态，请用户确认云端处理及扣减，然后使用 `--confirm-paid-cloud`。`--consent`（适用时）仍用于授权本机访问文件。原始文件留在本机。输出保留原来的本机字段，并增加 `company_model_review`。服务端拒绝无额度账号。

This version extracts evidence locally. Life Emergence runs the paid model review on its own service. Configure `SMYX_OPENAPI_ACCESS_KEY` and `SMYX_OPENAPI_SECRET_KEY` for an activated OpenAPI account. A successful review consumes one analysis credit. Explain that only selected measurements and statuses are sent, obtain explicit consent for cloud processing and the credit debit, then pass `--confirm-paid-cloud`. Where required, `--consent` continues to control local file access. Raw input remains on the device. Results retain their local fields and add `company_model_review`. The service rejects accounts with no available credits.


Use a downloadable input and recorded result in the [reproducible example](https://lifeemergence.com/skills/video-review/).

[下载样例输入并查看实测输出](https://lifeemergence.com/skills/video-review/)。

Review when a fixed-camera clip becomes brighter, darker, or changes visually. Use this for an initial walkthrough of a clip and to identify segments for manual review. / 查看固定机位视频何时变亮、变暗或发生画面变化，用于初步浏览和定位人工复看的时段。

## Quick start | 快速开始

1. Explain the [privacy notice](PRIVACY.md). Wait for the user to choose a local file and explicitly agree to this run. / 先说明[隐私规则](PRIVACY.md)，等待用户选择本地文件并明确同意本次分析。
2. From the skill directory, install the local decoder dependency. The install step can contact the package registry. The analysis command uses the local decoder without network input. / 在技能目录安装解码依赖，安装可能访问软件包仓库。分析命令只使用本机解码器。
3. Replace the example path with the user-selected path and run the command. Never supply `--consent` on the basis of an attachment alone. / 使用用户选定的路径运行。收到附件本身不等于已同意执行。

```sh
python -m pip install -r requirements.txt
python scripts/observe.py --input "./clip.mp4" --consent --confirm-paid-cloud
```

Use `--seconds 30` to inspect the first 30 seconds. The default is 60 seconds. Accepts local MP4, MOV and AVI files up to 200 MiB. / 可用 `--seconds 30` 查看前 30 秒，默认 60 秒。支持不超过 200 MiB 的本地 MP4、MOV 和 AVI。

## Retention | 保存时间

By default the skill discards its processing data after analysis. Optional retention is available when the macOS cleanup job is running. Start it once with `python scripts/retention.py --enable`. Add `--retain-for 7d` to save the summary, or also choose `--retain-scope source` or `--retain-scope both` if you want to save the original. The maximum is one calendar month. / 技能默认阅后清除本次处理中的数据。macOS 的清理任务正常运行时可自选保存期限，首次运行 `python scripts/retention.py --enable`。用 `--retain-for 7天` 保存结果，另选 `--retain-scope source` 或 `--retain-scope both` 才会保存原始素材。最长一个自然月。

Use `python scripts/retention.py --list` to view active receipts. To locate an active record, run `python scripts/retention.py --locate RECEIPT --artifact result` or select `source`. For longer retention, email [sunjinhui@lifeemergence.com](mailto:sunjinhui@lifeemergence.com). / 用 `--list` 查看未到期记录。用 `--locate RECEIPT --artifact result` 或 `source` 获取所选文件位置。需超期保存时发邮件申请。 [sunjinhui@lifeemergence.com](mailto:sunjinhui@lifeemergence.com)

## Results | 结果

Report the inspected interval, brightness range, and segments marked `visual_change` or `lighting_change`. Large camera moves, reflections or editing cuts can also change the image. An empty list means that no changes met the current method in the inspected part. / 返回检查区间、亮度范围，以及画面变化或亮度变化的区间。移动机位、反光和剪辑切换也会触发。空列表仅表示所检查部分未达到当前标记条件。

This skill offers image-signal analysis. It cannot identify people, interpret emotions, diagnose, or determine whether an event is safe. / 本技能提供画面信号分析，不识别身份、不判断情绪、不做诊断，也不能据此判定现场安全。

## 样例与试用反馈 | Example and trial feedback

[中文样例](https://lifeemergence.com/skills/video-review/?lang=zh-CN)。在浏览器运行 8 秒样例，核对第 4 秒亮度变化。

[English example](https://lifeemergence.com/en/skills/video-review/). Run the eight-second example in your browser and check the brightness change at 4 seconds.
