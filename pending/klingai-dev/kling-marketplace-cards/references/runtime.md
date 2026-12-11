# 可灵B端：账号、预览与交付

## 本版生成入口与验证范围

生成仅走可灵B端。可灵Image4模型沿用原包 `/image-generation/kling-4.0`；可灵视频模型使用 `/image-to-video/kling-4.0` 和 `/text-to-video/kling-4.0`。没有其他品牌生成路由或自动回退。

视频路由、请求结构与参数处理复用用户同目录的 `kling-script-to-video-2.0.1-skillhub.zip`，亦与同目录 3D 动画包的图生视频路由一致。本版完成本地请求构建、参数及确认流程检查，不据此声称官方参数已重新核实或在线生成成功。账号区域、权限、配额和服务端参数兼容性须在获批任务中验证；服务端拒绝时保留记录、说明原因，不擅自改参数重新付费提交。

Python 3.9+ 运行客户端；浏览器绑定需要 Node.js 18+。项目输入输出保存在用户工作目录；从其他目录执行时用脚本绝对路径。纯网页环境需要宿主服务端执行器；没有执行器只交付方案与输入清单，不伪称生成完成。

## 账号与区域

```bash
python3 scripts/studio.py auth
python3 scripts/studio.py bind
```

已绑定账号或宿主安全注入的 KLING_API_KEY 可直接使用。bind 打开可灵官方设备授权，由用户在页面完成；绑定使用客户端实例标识、设备名、主机名和运行平台。共享凭证保存在本机，不加入项目、ZIP 或对话。区域由 KLING_REGION 选择 cn 或 sg，对应 api-beijing.klingai.com 或 api-singapore.klingai.com，须与账号匹配。不得为测试而索取用户在聊天中提供密钥。

## 本地参数与限制

- `image`：一张结果，请求 2k，最多 10 张 PNG/JPEG 商品参考；省略参考为文字生图。支持画幅：16:9、9:16、1:1、3:4、4:3、21:9、3:2、2:3。
- `animate`：一段视频，必须有首帧，可选尾帧；不暴露画幅或音频开关。请求 3–30 秒整数，默认 5 秒；有尾帧时沿用源客户端的 1080p 请求，否则省略分辨率由接口决定。
- `text-video`：一段视频，无参考图入口。画幅支持 16:9、9:16、1:1、3:4、4:3、21:9；请求 3–30 秒整数，默认 5 秒；无分辨率或音频开关。

以上是本地客户端允许值，不是本次重新核实的官方支持承诺。不能擅自更改用户要求来通过校验；未暴露字段不要写入提示词冒充参数。

## 预览、审批与计费

先运行 SKILL.md 中所需命令。加 `--dry-run` 只做本地参数检查，不保存确认编号、不提交任务；默认模式建立本地 review_id，每项使用独立 state。

把完整提示词、参考图及用途、模型、任务数、时长、画幅和分辨率给用户复核。准确文案及宿主排版方案也必须复核。可用 `--estimate` 填入已核实的账号报价、币种及来源；拿不到单价明确“金额待核对”。仅收到当前版本明确同意后，在原命令追加 `--submit-approved` 和对应编号。

绑定后、切换账号或改动素材/参数/报价后重新预览。预览摘要会绑定输入内容；不能把另一项批准复用到本项。用户撤销时执行 `cancel-review --state 原记录路径`。脚本只能核对确认编号与预览匹配，用户是否实际批准仍由宿主负责，不伪造批准。

已提交或提交状态不明时保留 state，查原单，避免重复计费。不得自动换模型、改参数或重生整套。

## 查单与回传

```bash
python3 scripts/studio.py collect --state jobs/image01.json --output deliverables/image01.png
python3 scripts/studio.py collect --state jobs/video01.json --output deliverables/video01.mp4
```

可加 `--wait 60` 有限等待。遇到状态不明先按原记录查询；必要时仅在控制台核实原任务后使用 `--task-id` 修复该记录。请求记录不能当作媒体文件或下载地址。

有实际服务端用量就回传，无返回标“未返回”。下载后读取实际文件或可信元数据，核对格式、分辨率、视频时长与用户要求；成功回执不代表质量验收通过。下载和生成完成不等于宿主已排字、拼图、剪辑或配音。

逐模块记录至少包含：module_id、sku、kind、purpose、target_size、aspect_ratio、references、layout、exact_text、evidence、status、state_path、output_file、validation。视频另记录 requested_duration、motion、first_frame、last_frame、audio_requirement 与实测数据。修改只新增选中模块版本，保留其他模块与旧文件。

绑定、生成和查单标识为 kling-marketplace-cards/2.1.0，带 channel=github；识别到宿主时附 host。DO_NOT_TRACK=1 可仅发送包名与版本。
