# 可灵 4.0 接口与参数注册

核对日期：2026-12-11。以下来自可灵官方开放平台当前文档，不是 KLink 通用文生视频参数。账号权限、合同和服务端实际回执优先；离线测试不等同于真实账号联调。

## 官方依据

- 图像生成：https://kling.ai/document-api/api/image/4-0/image-generation
- 图生视频：https://kling.ai/document-api/api/video/4-0/image-to-video
- 原任务查询：https://kling.ai/document-api/api/image/4-0/image-generation/query-image-generation-single
- 计费说明：https://kling.ai/document-api/productBilling/billingMethod

## 区域与鉴权

复用 `account.py`：中国 `https://api-beijing.klingai.com`，新加坡 `https://api-singapore.klingai.com`；使用 `Authorization: Bearer`，JSON 请求体。区域和授权区域必须一致，密钥不写入任务记录或 HTML。

## image

真实地址：`POST /image-generation/kling-4.0`。

|字段|本包实现|
|---|---|
|contents[0]|`{"type":"prompt","text":"完整提示词"}`|
|参考商品图|`{"type":"refer_image","id":"ref1","url":"HTTPS 或裸 Base64"}`|
|settings.result_type|固定 single|
|settings.n|固定 1；一次确认只提交一张|
|settings.resolution|2k、4k、8k；默认 2k|
|settings.aspect_ratio|16:9、9:16、1:1、4:3、3:4、3:2、2:3、21:9、auto；默认 9:16|
|options.external_task_id|提交前生成唯一外部编号，写入原任务记录|

图片 / 参考素材上限 10 张。图像提示词：参考图 ≤7 张时 ASCII 字符 / 50000 + 非 ASCII 字符 / 21000 ≤1；8–10 张时按 10000 / 4200 校验。命令行允许不传参考图（官方文生图能力），但本服装业务和 HTML 必须有商品图。

## animate

真实地址：`POST /image-to-video/kling-4.0`。

|字段|本包实现|
|---|---|
|contents[0]|prompt；ASCII 字符 / 26000 + 非 ASCII 字符 / 11000 ≤1|
|first_frame|必需；`id=start`，真实 HTTPS 或本地 PNG/JPEG 裸 Base64|
|middle_frame|可重复；命令行 `--middle`，按顺序编号|
|last_frame|可选；命令行 `--last`，`id=end`|
|settings.duration|3–30 秒整数；本包默认明确传 15|
|settings.resolution|720p、1080p、4k；默认 1080p|
|settings.dynamic_range|sdr 或 hdr；默认 sdr，hdr 不兼容 720p|
|options.external_task_id|唯一外部编号，用于原单恢复|

关键帧合计最多 10 张。首帧、中间帧、尾帧依次进入 contents。该入口没有注册 `aspect_ratio` 或音频开关，不能随意拼入；9:16 通过确认首帧控制。官方未传 duration 时默认 10 秒，本包不依赖该默认。参考视频 / refer_image / element / voice 属于 Omni 入口，不可混入本入口。

本地 PNG/JPEG 校验大小、文件标识、宽高至少 300px、宽高比 2:5–5:2；远端仅接受无用户名密码的 HTTPS，远端文件内容和尺寸由平台进一步校验。图像格式和画面细节仍需视觉验收。

## 查单、回执与下载

`GET /tasks?task_ids=系统任务号`，或 `GET /tasks?external_task_ids=原外部任务号`。成功响应 `code=0`；提交 `data` 为任务对象，查单 `data` 为任务数组。

任务状态为 submitted、processing、succeeded、failed；成功 outputs 按 image / video 取 url。只下载原订单成果，不创建新任务。结果链接有时效，应及时保存（官方文档标注保留 30 天）。服务端 `usage` / `billing` 与实际扣量字段原样返回；视频计价依据最终 `usage.output_duration`，不是未经核对的媒体时长或本地估算。

## 本机 HTML 桥接契约

全部 POST 必须同源、JSON、携带页面一次性服务令牌；只监听回环地址，无跨域许可。页面不直接请求生产 API。

- `/api/upload`：session（首次可省）、role=garment/first、data=裸 Base64；返回会话和尺寸。
- `/api/preview`：session、action=image/animate、prompt、settings、quote；animate 加 first_confirmed=true。image 仅接受 resolution；animate 接受 duration/resolution/dynamic_range。报价为 rate/currency/source，必须明确当前规格的正数费率。
- `/api/submit`：session、action、review_id、confirmed=true；复用原预览固定请求并重新校验账号指纹，不接收新的提示词或任意生产参数。
- `/api/collect`：session、action；按已保存 state 查单，成功后返回 media_url/download_url。
- `/api/cancel`：session、action；仅取消本地未提交预览。
- `/api/capabilities`：只读注册规格。

提交不明保存原 state 和外部编号；有非终态订单时禁止重建预览和更换素材；同一确认编号只能提交一次。页面修改参数即作废页面确认，服务端以原预览编号和固定请求核对。取消已提交任务、跨进程页面恢复、自动合同报价与自动配乐均未实现。
