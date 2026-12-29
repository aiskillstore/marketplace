# 可灵执行契约｜2.1.0

## 4.5写作适配≠生成契约迁移

本版新增的kling-v4-5-preview文生／单首帧规则只负责提示词，与下面原4.0调用契约分开。附件没有4.5生成端点、鉴权或合法参数表，不能全局替换路径。prompt45输出附带目标模型记录；旧studio入口检测记录或显式4.5目标会停止，不能降成4.0。仅提示词不查账号、不上传、不提交生成。首尾帧、参考片改编、编辑／延长不在附件覆盖范围；现有能力不因附件而被删除或冒称已迁移。

## 唯一供应商与真实路由

图片 `/image-generation/kling-4.0`；文生视频 `/text-to-video/kling-4.0`；关键帧 `/image-to-video/kling-4.0`；参考视频改编 `/omni-video/kling-4.0`。中国区api-beijing.klingai.com，国际区api-singapore.klingai.com；与账号区域一致，Bearer API Key。无凭证不生成，不能在聊天索取明文Key。不自动切换模型／供应商／区域，不自动重提付费请求。

图片本包一次一张，可明确2k／4k／8k；最多10参考图。视频3–30整数秒、720p／1080p／4k，默认1080p；生成时长与剪辑切点分离。官方更多关键帧／主体／参考片组合不等于本包已暴露：本包首帧＋可选尾帧，改编单原片＋最多一张外观参考图。

## 输入预检

Pillow真实解码PNG／JPEG，宽高≥300px、≤30MB、比例2:5–5:2；非标准EXIF方向先由用户确认规范，不静默旋转。视频真实下载解码，3–30秒、≤300MB、宽高700–4553px、总像素≤8294400、比例2:5–5:2、帧率24–60。HTTPS分享页不等于媒体，verify-remote是允许真实读取并预检，不是生成授权。不向其他生成服务上传用户素材。

视频prompt加权英文/26000＋非英文/11000≤1；图片0–7参考英文/50000＋非英/21000≤1，8–10参考英文/10000＋非英/4200≤1。超限暂停，不擅自删字。素材ID唯一，提示词用@id明确各自职责。

## 声音

仅全能改编暴露audio=native／original，必须明确选择。original须有原片，只保留所选原片原声，不保证跨镜延续音乐或声线。文生／关键帧接口不套用audio，不编造mute。MV原曲为本地主音轨；无音乐片明确去除片段音轨。

可灵TTS `/v1/audio/tts`仅中英文正文朗读、1–1000字符、0.8–2.0速度；合法音色需当前账号确认。旧同步回执没有音频地址时核对原单，不套用/tasks猜测恢复。TTS不参与歌曲制作，不等于演唱／口型。

## 授权、付费与预算

仅在用户明确请求原契约覆盖的生成任务时，先完整预览prompt／正文、素材、参数、任务数、计费类型及估价或未知费用，等待用户下一条明确同意。追加原review_id只提交一次；内容、规格、素材、账号、估价、项目时间线变化使确认失效。中断从state查原单。方案、上传和样片认可不授予下一笔生成权限。

MV镜头生成绑定--project与--shot-id；项目在提交前预留估价，collect即使未采用／未下载，也同步实际账单。全部项目修改使用读—改—写事务锁，避免覆盖预算与其他镜头。指定总预算时，缺估价、币种混用、未对账费用或剩余额度不足均暂停。估价不保证等于最终扣费；没有自动付费批量队列。单独镜头入口仅用于用户明确要的单项任务，不绕过项目预算。

## 查单与交付

/tasks返回data数组；用task_ids或external_task_ids之一。保存终态、outputs、usage、billing及真实产物。成功链接不是本地成品；下载后解码、数帧、规格检查，视觉仍需人工复核。重复取回同一已验收文件可复用；不覆盖其他文件。未知费用不填零。账单与素材采纳独立，失败任务也对账。

官方依据：
- https://klingai.com/document-api/api/get-started/authentication
- https://klingai.com/document-api/api/image/4-0/image-generation
- https://klingai.com/document-api/api/video/4-0/text-to-video
- https://klingai.com/document-api/api/video/4-0/image-to-video
- https://klingai.com/document-api/api/video/4-0/video-omni
- https://klingai.com/document-api/api/video/4-0/text-to-video/query-text-to-video-single

本包的离线／本地测试不证明付费模型质量、账号区域权限、口型或人物连续性自动识别。
