# 账号、预览与交付

本包的在线入口为参考生图／改图；图生视频；语音合成。Python 3.9+ 运行客户端，浏览器绑定还需要 Node.js 18+。项目输入输出保存在用户工作目录；从其他目录执行时，用脚本的绝对路径。

## 账号与区域

```bash
python3 scripts/studio.py auth
python3 scripts/studio.py bind
```

已绑定账号或宿主注入的 KLING_API_KEY 可直接使用。bind 打开可灵官方设备授权，由用户在页面完成授权；绑定使用客户端实例标识、设备名、主机名和运行平台。共享凭证保存在本机，勿把其加入项目或对话。区域由 KLING_REGION 选择 cn 或 sg，对应 api-beijing.klingai.com 或 api-singapore.klingai.com；须与账号匹配。纯网页环境使用宿主服务端执行器运行脚本，向页面返回预览或媒体链接。没有执行器时交付方案及输入清单。

## 预览与计费

先运行 SKILL.md 中适用的命令。可加 --dry-run 只检查参数，或用默认模式拿本地 review_id。每项使用独立 state。把全部提示词、参考图用途、任务数、时长与画幅或语音字符数给用户复核。可用 --estimate 填入已核实的账号报价；拿不到单价时明确金额待核对。只有收到当前预览的明确同意才在原命令后追加 --submit-approved 及对应编号。逐镜审批支持只重做一项。绑定后、切换账号或改动素材时重新预览。用户撤销时用对应脚本的 cancel-review --state 原记录路径。已经提交的任务按原记录查询，避免重复计费。

## 查单与回传

图像或视频使用 scripts/studio.py collect --state 原记录路径，可加 --wait 60 和 --output 目标文件。服务端返回用量时回传实际数值；未返回时标记“未返回”。提交状态不明时保留原状态文件，核对原账号的任务。图片与视频交付时检查实际文件或可访问链接以及格式、分辨率与时长。

配音以 scripts/speech.py collect --state 原记录路径 获取音频链接，或加 --output narration.mp3 下载并测量时长。TTS 使用 POST 的原始音频回执；响应中断或没有音频时到原账号控制台核对，勿自动重发。

绑定、生成和查单默认使用包名 kling-product-ugc-video/2.0.1 并带 channel=github。支持识别的宿主还会附 host。DO_NOT_TRACK=1 可仅发送包名及版本。
