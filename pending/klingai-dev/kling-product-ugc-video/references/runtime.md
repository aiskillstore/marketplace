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

绑定、生成和查单默认使用包名 kling-product-ugc-video/2.3.2 并带 channel=skillstore。支持识别的宿主还会附 host。DO_NOT_TRACK=1 可仅发送包名及版本。

## 视频模型和计费

图生视频调用 /image-to-video/kling-4.5-preview，4.0 使用 /image-to-video/kling-4.0。
仅 cn 的兼容操作参与 4.5 自动选型，sg 沿用原区域的 4.0。默认 auto 仅采信当前账号和操作在 15 分钟内的有效结果。宿主可通过 KLING_45_ACCESS 提供已核实的 JSON，含 region、checked_at（Unix 秒）、key_sha256 和支持的操作布尔值（animate）。切勿编造权限、请求用户在对话中粘贴密钥或输出密钥摘要。用户明确要求 4.5 而权限未知时，告知风险，待批准后只试一次。禁止用生成请求探测权限。
默认视频 5 秒、1080p。4.5 支持 480p、1080p，3–45 整秒，默认 director，可指定 precision。4.0 支持 720p、1080p，3–30 整秒。用 --dry-run 只预检。默认预览返回 model、route、reason 和 settings，确认后才可使用对应 review_id。1103 或 HTTP 403 带 1103 且明确未受理时记为拒绝，下一次 auto 重新预览 4.0。若有疑似任务号，先查询原单。1102 时只给当前生成类型和区域的一条试用入口，保留提示词。未确认原任务结果前不再次提交。

首次有创作任务时，优先按[关联草稿与恢复生成](purchase.md)绑定并开启检测。恢复任务使用该说明中的新确认方式。
