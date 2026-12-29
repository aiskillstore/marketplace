# Kling 4.5 Preview 与 4.0 兼容规则

## 操作与接口

| 环节 | 实际接口 | 说明 |
| --- | --- | --- |
| 定妆、三视图、表情页、换装、分镜关键帧 | POST /image-generation/kling-4.0 | Image 4.0，2K，单张输出；无 Image 4.5 接口 |
| 单人试镜、单镜预览、确认后的连续视频片段 | POST /image-to-video/kling-4.5-preview | 北京区；首帧、可选尾帧；3–45 整秒；1080p 默认或 480p；director 模式 |
| 兼容视频路线 | POST /image-to-video/kling-4.0 | 同一原区域；3–30 整秒；保留原有首尾帧与默认参数，可指定 720p、1080p、4k |
| 原任务查询 | GET /tasks?task_ids=... 或 external_task_ids=... | 使用原区域、原任务，不重新生成 |

以上来自本项目已有视频工作室 4.5 Preview 发行包的接口约束，不是本次实时服务目录核验。未进行真实付费出片，不保证任何账号当前已开通。宿主需在运行时核对当前官方规则；不按模型名推测未公开的接口。本次未增加独立的样片转正入口：480p 结果只作为视频样片交付，要转正需另用具备该流程的服务，重新确认费用。

## 提交前的模型选择

- 默认 --model auto。同一凭据、来源、区域、操作近 15 分钟有可信权限依据，且规格兼容时选 4.5；明确无权限、权限未知或国际区时提交前选 4.0。未知不等于账号未开通。
- 生图固定 Image 4.0；自动模式下不虚构 4.5 生图。显式对 image 指定 4.5 会报错，提示重新选择。
- 显式 --model 4.0 始终使用 4.0；显式 --model 4.5 不静默降级、不跨区。权限未知时如实说明提交可能被拒绝；明确被拒绝时停止并提出可选的 4.0 方案。
- 720p / 4k 在自动模式选择 4.0。480p 或超过 30 秒但未能选择 4.5 时停止，不默改 1080p、不截短、不自动拆段。请用户确认重新分组、调整规格或显式尝试 4.5。
- 两种路线均不新增未开放的音频开关，不保证必定有台词、口型或音轨。实际有音轨后再评价。
- 4.5 使用 director，不自动选择需要额外白名单的 precision。首尾帧本地 PNG/JPEG 校验尺寸：各边至少 300px，长短边比不超过 2.5，单张不超过 30MB；HTTPS 素材由服务端校验。不裁剪、删帧来迁就模型。

## 权限依据不是登录状态

--auth-status 只证明当前凭据可用，不证明 4.5 权限；不以历史任务文件或查询成功作为当前权限证据，不发起付费探测。
可信宿主在核实当前用户本操作的权限后，可注入 KLING_45_ACCESS（JSON），包含 region='cn'、checked_at（Unix 秒）、key_sha256（当前规范化 API Key 的 SHA256），以及 frames 或 animate 的布尔值；也可用本包操作名 trial / video。并列别名必须一致。15 分钟后失效，换凭据或来源不复用。本包也仅从已授权真实创建的有效受理响应记录短时、凭据绑定的签名依据。创建 4.5 视频时，正常响应中的业务码 1103 和 HTTP 403 响应体中的顶层 code 1103（数字或字符串）均记录为本操作权限拒绝。原请求不自动重发。拒绝记录有效期间，下一次自动预检会在兼容规格下选用 4.0，提交前需要重新确认。普通 403、无效响应、超时和查询失败均不作为权限拒绝依据。

## 预检、确认与重复计费保护

1. 准备真实素材和提示词，运行生成命令加 --dry-run。只本地构造请求，返回实际 model、route、reason、settings、generation_tasks=0，不生成新任务。
2. 向用户展示实际模型、规格、数量和费用规则，取得对应范围确认。实际生成命令必须追加 --confirmed-model kling-4.5-preview 或 kling-4.0，与预检结果一致。
3. 提交前再次选择；若权限或模型发生变化，确认不匹配即停止，重新预检并确认。不能把用户同意 4.5 当成同意任意模型。
4. 一旦发送创建请求，不因 1103、HTTP 错误、超时、缺任务号、异步失败或下载失败自动改模型再发。保留原记录，先 collect 核对；有效任务继续查询下载。
5. 确认旧单没有任务或已终止、用户同意新的模型和费用后，才能新建版本或记录提交 4.0。回执未知仍保持原单保护，不能更换记录名绕过；只有角色包原有 --retry-unknown 的显式同编号恢复分支按原模型执行。
6. 新回执保存实际模型、路由、参数、区域与选择理由；不会保存明文密钥。旧版无模型字段的 4.0 回执仍可续查。故事板内容指纹与实际请求指纹分开，防止新增 4.5 参数误使关键帧、审稿或视频失效。

## 使用示例

角色包视频预检：
```bash
python3 scripts/kling.py trial --approved-look looks/base-v1.json --prompt-file trial.txt --duration 5 --model auto --state jobs/trial-v1.json --dry-run
# 确认预检结果是 4.5 后；若是 4.0，将确认模型改为 kling-4.0
python3 scripts/kling.py trial --approved-look looks/base-v1.json --prompt-file trial.txt --duration 5 --model auto --confirmed-model kling-4.5-preview --state jobs/trial-v1.json
```
故事板视频预检：
```bash
python3 scripts/kling.py video --project job/storyboard.json --item C02 --model auto --dry-run
# 当前故事板、首帧和模型均经确认后
python3 scripts/kling.py video --project job/storyboard.json --item C02 --model auto --confirmed-model kling-4.5-preview
```
所有生图正式提交同样追加 --confirmed-model kling-4.0。使用 --model 4.5 可明确尝试 4.5，--model 4.0 可明确选择兜底。对视频可加 --resolution 480p / 1080p；4.0 另支持 720p / 4k。两次命令保持规格、素材和提示词完全相同。

## 对标优化

本次参考了公开检索中的角色参考表、视频分镜类技能和 Beatra AI Video Studio 的流程组织，仅提炼流程原则，不复制第三方代码：角色身份与造型分开、复用用户素材、按操作选路线、单独确认计费、检查真实产物、采用最小返修。未取得 SkillHub 官方同类排行榜，公开安装数只代表检索结果中的热度，不声称为 SkillHub Top 排名。保留稳定 slug，避免升级后产生两个不同的技能身份。
