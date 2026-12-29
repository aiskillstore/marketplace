# 商品 HTML → 可灵 B 端视频

本包保留商品多视图图片能力，新增商品图生视频、文生视频和参考视频改编。HTML 采用离线配置交接，不连接本地服务器，不持有密钥，不自动提交。

## 官方接口与参数依据

核对日期：2026-12-11。使用可灵官方开放平台，不使用第三方转接服务。

| 本包入口 | POST 接口 | 已实现参数 |
|---|---|---|
| image | /image-generation/kling-4.0 | 原图片能力保留 |
| text-video | /text-to-video/kling-4.0 | prompt；duration、resolution、aspect_ratio、dynamic_range |
| animate | /image-to-video/kling-4.0 | prompt、first_frame、可选 middle_frame/last_frame；duration、resolution、dynamic_range |
| remix | /omni-video/kling-4.0 | prompt、1 段 base_video 或 feature_video、可选 1 张 refer_image；duration、resolution、aspect_ratio、dynamic_range、audio |

官方依据：
- https://klingai.com/document-api/api/video/4-0/text-to-video
- https://klingai.com/document-api/api/video/4-0/image-to-video
- https://klingai.com/document-api/api/video/4-0/video-omni

视频时长支持 3–30 秒整数，本包命令默认 10 秒，HTML 默认 15 秒。清晰度支持 720p、1080p、4k，默认 1080p；HDR 仅支持 1080p/4k。未知参数直接拒绝，不默默丢弃。纯英文提示词最多 26,000 字符，纯非英文最多 11,000 字符，混合按官方加权公式校验。

**图生视频没有 aspect_ratio 请求字段**：本包的 --aspect-ratio 是预期画幅，用于核验本地或 HTML 图片尺寸，不透传给图生视频接口。所有关键帧必须与预期画幅相符（允许 1% 尺寸舍入误差），否则停下请求用户确认裁切或补白。图生视频入口为保证比例核验，仅接受本地 PNG/JPEG 或 HTML 内嵌图片，不接受远程 URL；原图片生成入口仍支持 HTTPS URL。关键帧宽高至少 300px，比例 2:5–5:2，单张不超过 30MB，总数最多 10 张。需使用单视图或已确认的模特上身图，不默认将四区拼图作为视频首帧。

图生视频和文生视频未开放独立声音开关，不承诺静音。声音需求写入完整提示词；有配乐需求时另行确认后期配乐。remix 的 audio 只支持 native / original；original 保留输入视频原声。参考视频需为接口可读取的 HTTPS MP4/MOV，3–30 秒、最多 300MB，宽高 700–4553px、面积不超过 8294400、比例 2:5–5:2、帧率 24–60fps。本入口仅支持 1 段视频与至多 1 张图片，是本包保守限制，不代表官方上限。远程视频的真实尺寸/时长需由助手核对或由服务端验证，不声称本地离线校验已验证远程内容。

## 1. 生成或打开 HTML

随包页面：assets/product-video.html。已有商品展示 HTML 时可将相同表单与导出逻辑整合进去，或从展示页引导用户打开本页；本包没有自动修改外部 HTML 的功能。

助手将已核对的商品单视图交给用户，用户在页面上传，填写 SKU、完整提示词和规格，选择是否提供尾帧，再点击“导出视频配置”。页面检查素材和规格，输出商品视频配置.json。图片以 data URL 内嵌，无需另外搬运图片；配置不含账号凭据、review_id、state、提交开关或命令。文生视频不传图片。

## 2. 助手导入与核对费用

从包根目录运行。将路径换成本次真实文件，每个新任务使用新的 state 路径。先离线校验，不发网络请求：

```bash
python3 scripts/studio.py from-config --config /absolute/path/商品视频配置.json --state /absolute/path/work/video.json --dry-run
```

助手核对本账号实际费率，不把参考价格当固定价格。展示模型、接口、完整提示词、商品和素材用途、目标画幅、时长、清晰度、动态范围、1 段任务、单价及适用计费条件、预计总费用、币种和报价来源。普通图生视频可按适用每秒价乘目标时长；参考视频任务必须同时考虑适用输入时长费用。找不到适用报价时明确“待核对”，**不得提交**。

核对后预览，将 --estimate 的内容替换为真实报价（以下仅示意，不能按占位报价提交）：

```bash
python3 scripts/studio.py from-config --config /absolute/path/商品视频配置.json --state /absolute/path/work/video.json --estimate '本账号预计总价、币种、适用费率和来源'
```

预览返回 awaiting_confirmation、review_id 和 generation_tasks=0。截图或浏览 HTML 不等于同意生成；助手必须等待用户明确确认这组参数和费用。JSON 不得自行携带确认标记。

## 3. 确认后提交一次

在用户明确确认后，用原配置、原 state、同一报价追加确认编号：

```bash
python3 scripts/studio.py from-config --config /absolute/path/商品视频配置.json --state /absolute/path/work/video.json --estimate '同一真实报价' --submit-approved REVIEW_ID
```

报价、账号、提示词、素材、SKU 或规格变化均重新预览并征得确认。缺少报价禁止视频提交；--estimate 是经助手核对的说明，不是自动报价接口，也不能单靠有文字就认定报价真实。确认编号绑定请求及账号，一次性使用；已有提交记录不得再次生成。网络提交结果不明时保留原 state，用 collect 查原单，不换 state 重交。

## 4. 原任务查单与下载

```bash
python3 scripts/studio.py collect --state /absolute/path/work/video.json --wait 60 --output /absolute/path/商品展示视频.mp4
```

collect 使用 /tasks?task_ids= 原任务 ID 查询；提交结果不明时按外部任务号恢复。查单必须使用原账号。processing/submitted 时继续查同一任务，不自动生成新任务。succeeded 后才读取 video 输出并下载到新文件名，不覆盖已有文件。失败时展示原任务号及服务端原因，不自动重提。待确认预览可用 cancel-review 作废，但这不是取消已提交远程任务。

交付视频文件、实际接口、任务号、状态、预计报价和实际 usage/billing/final_unit_deduction/final_balance_deduction（如接口返回）。实际目标计费时长以 usage.output_duration 为准；适用参考输入计费还需结合 input_duration。未返回实际扣量则写“待账单核对”，不把预计金额当实扣。

## 直接命令入口

```bash
python3 scripts/studio.py animate --first product.png --aspect-ratio 9:16 --duration 15 --resolution 1080p --prompt-file video.txt --state work/animate.json
python3 scripts/studio.py text-video --aspect-ratio 9:16 --duration 15 --resolution 1080p --prompt-file video.txt --state work/text.json
python3 scripts/studio.py remix --role feature_video --source-url https://example.org/reference.mp4 --reference product.png --duration 15 --resolution 1080p --aspect-ratio 9:16 --audio native --prompt-file video.txt --state work/remix.json
```

以上命令默认只预览。提示词引用素材 ID 时，首帧为 @start、中间帧为 @middle1 等、尾帧为 @end；参考视频为 @source，参考图为 @ref1。商品多视图与视频是两个分别报价、分别确认的任务，上游图片未回收前不提交依赖它的视频。

## 验证与边界

离线回归：python3 scripts/test_video_workflow.py。测试使用模拟账号、模拟任务响应和模拟下载，不访问生产 API、不扣费。实际账号鉴权、额度、模型权限和端到端生成仍需用户授权后另行验证；不能将离线通过描述为生产生成成功。
