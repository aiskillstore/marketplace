# 账号、确认与结果回收

命令从包根目录运行。Python 3.9+；首次浏览器绑定需 Node.js 18+。本地合轨需 FFmpeg，可通过 FFMPEG_BIN 指定。示例素材、目录和 HTTPS 链接都应换成本次已授权的真实输入。

## 账号与隐私

复用 KLING_API_KEY 或本机绑定凭据；查看状态 `python3 scripts/studio.py auth`，首次绑定 `python3 scripts/studio.py bind`。区域 KLING_REGION=cn 或 sg。凭证由宿主安全注入或浏览器绑定，不在聊天、HTML、日志或任务记录中暴露。浏览器仅用于首次账号授权或本机工作台。

User-Agent 保留本包标识、版本与 channel=skillstore；DO_NOT_TRACK=1 时只发送包名和版本。包名与元数据仍为 2.0.1，本次原包更新未自行发布新版本。

## HTML 入口

Mac 双击包根目录 `打开试穿工作台.command`；它启动本机服务并打开浏览器，成果写入用户 Documents 下的“可灵模特试穿成果”目录。保持启动窗口开启，关闭或 Ctrl+C 停止服务。仅静态打开 assets/mirror-studio.html 不会生成，也不应假装能直接调用 API。

宿主也可启动 `python3 scripts/web_app.py --workdir /absolute/path/mirror-jobs --open`。有端口冲突时显式指定 `--port 其他可用端口`。不要在只支持短命令的执行环境托管长期服务。

页面先上传商品图、编辑上身图提示词，再按当前规格填写账号单价、币种和来源。预览核对后勾选并明确点击付费提交；查单下载图片、确认首帧后才预览并提交视频。每次查单只查询一次，不自动重提任务。已有 9:16 上身首帧可直接上传，只提交视频阶段。

页面会话刷新或服务重启后不能恢复；已写入 workdir 的原 JSON 任务记录保留，可由宿主用原记录继续查单。不要新开订单来代替恢复。截图式静态页面、导出 JSON 或仅填写表单均不构成付费同意。

## 命令行确认

生成命令默认只预览，保存 review_id；`--dry-run` 仅离线校验，不保存预览编号。完整展示素材、提示词、模型/能力、规格、任务数、账号适用报价与来源。取得用户对这一组明确同意后，给原命令追加 `--submit-approved REVIEW_ID`。更换账号、素材、提示词、规格或报价后重新预览。

每个阶段使用不同且固定的 state；一次确认只提交一个生成任务。图片与视频阶段分别确认，不能把图片回执当作视频授权。账号单价未核对时不要提交；通用命令行的 estimate 是文字说明，不会自动读取合同或换算价格。

## 注册参数与回收

本包只注册 image / animate。image 使用 --reference、--aspect-ratio、--resolution；animate 使用 --first、可重复 --middle、--last、--duration、--resolution、--dynamic-range。不要调用未注册的 text-video / remix 等动作；不要给图生视频传未经官方注册的画幅或音频参数。详细限制见 [接口与参数](api.md)。

```bash
python3 scripts/studio.py collect --state 原记录.json --output 新成果路径.mp4
python3 scripts/studio.py collect --state 原记录.json --wait 60
python3 scripts/studio.py cancel-review --state 未提交记录.json
```

collect 默认单次查询；命令行 --wait 可在明确支持等待的环境限定等待。任务状态、任务号及实际 usage/billing 按服务端返回。成功并下载才算本机交付。查询失败、暂不可见或提交结果不明时，继续原 state 查单；必要时在控制台核实后用 `collect --task-id 系统任务号` 修复原记录。绝不自动新建付费任务。

原文件名已有成果时用新的 --output；不要覆盖素材或订单。cancel-review 只取消本地未提交预览，不取消远端任务，也不承诺退款。

## 可选配乐

HTML 不自动配乐。复用已有 scripts/media_tools.py 与 scripts/local_media.py；生成音乐是额外收费任务，需单独展示提示词、报价及用户确认。已有授权音乐可直接本地合轨；新配乐用已回收视频的可访问 HTTPS URL 和不超过 200 字符的音乐简报。视频配乐支持 3–20 秒，因此 21–30 秒视频不能直接套此步骤。

```bash
python3 scripts/media_tools.py video-bgm --video-url https://example.org/approved-clip.mp4 --prompt-file music.txt --state work/music.json
python3 scripts/media_tools.py collect --state work/music.json --format wav --output score.wav
python3 scripts/local_media.py mux silent.mp4 score.wav mirror-final.mp4
```

首条默认只预览；用户确认后才追加 --submit-approved REVIEW_ID。已有配乐任务必须由原脚本 collect 回收，不交给 studio.py 查单。合轨以音乐替换原视频音轨。未返回实际费用时标注待账单核对，不保证图生视频天生无声。

官方配乐依据：https://kling.ai/document-api/apiReference/model/videoToAudio 。计费依据：https://kling.ai/document-api/productBilling/billingMethod 。

## 离线验证与真实联调

`python3 scripts/test_workflow.py` 使用模拟凭证、模拟回执和临时素材，验证接口参数、报价、一次性确认、异常保留原单、查单下载及同源安全，不调用真实付费接口。真实验收需在用户提供有效授权并确认报价后，依次完成一张上身图和一段视频，检查实际用量、媒体规格与服装质量；离线通过不能宣称真实付费联调已完成。
