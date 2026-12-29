# 可灵 B 端执行

命令从包根目录运行。Python 3.9+；首次浏览器绑定需要 Node.js 18+。项目工作目录用绝对路径也可。将示例路径和 example.org 素材替换为用户已授权、接口可读取的真实输入。

## 账号和渠道

已有凭据可通过 KLING_API_KEY 或本机绑定凭据使用。查看状态用 python3 scripts/studio.py auth；首次绑定用 python3 scripts/studio.py bind。区域为 KLING_REGION=cn 或 sg。由宿主安全地注入密钥，聊天与任务文件中无需包含密钥。浏览器仅用于授权。

请求的 User-Agent 包含本包标识、版本和 channel=skillstore；DO_NOT_TRACK=1 时仅发送包名和版本。渠道与调用宿主分别记录。

## 预览、确认与查单

在素材足够时先不带提交参数运行生成命令，保存 review_id。加 --dry-run 只做离线参数检查。把全部提示词或逐字稿、素材用途、模型/能力、画幅/时长、任务数和预计消耗给用户。多任务展示总数与逐项费用。已有账号报价可用 --estimate 标注单价、币种和来源。只在用户明确同意这组参数后，给原命令追加 --submit-approved REVIEW_ID。更换账号、素材、提示词或规格后重新预览。每次新任务使用不同的 state 路径；提交不明时保留同一记录并查询原单。

## 专项媒体接口

本包的专项任务用 python3 scripts/media_tools.py collect --state 原记录.json，附 --output 新文件路径 可下载。取消预览用 python3 scripts/media_tools.py cancel-review --state 原记录.json。数字人和配乐可按相同 state 再查询；TTS 优先读取提交回执，提交中断时核对原账号记录。收费单位为资源包 Units，实际金额取决于账号合同；交付服务端实际扣量及任务号。

文字短音频的 prompt 最多 200 字符；时长 3–10 秒，可精确到 0.1 秒。有画面时使用 video-bgm，video_url 指向 3–20 秒、100 MB 以内的 MP4/MOV；bgm_prompt 最多 200 字符。两者公开参考均为 0.25 Units/次。用 collect --format wav --output score.wav 下载 WAV 或用 --format mp3 下载 MP3。长段落需另行确认分段效果和任务数，短样不保证长曲连续性。

接口与计费依据可复核可灵官方文档。https://kling.ai/document-api/productBilling/billingMethod

文字音频与视频配乐接口文档：https://kling.ai/document-api/apiReference/model/textToAudio 和 https://kling.ai/document-api/apiReference/model/videoToAudio
