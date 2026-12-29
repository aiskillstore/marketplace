# 账号、预览、提交与恢复（2.1.0）

从包根目录执行。Python 3.9+；首次浏览器绑定 Node.js 18+。`doctor.py` 不读取账号、不联网、不安装依赖。`studio.py auth` 是只读联网查询，`bind` 会启动授权。

## 账号与区域

由宿主注入 KLING_API_KEY 或使用本机绑定凭据。区域 `KLING_REGION=cn`／`sg`；任务回收要求当前凭证指纹与原提交一致，凭证轮换也会阻止自动查单，应恢复原凭证或在控制台人工核对，当前没有跨账号迁移命令。

不将明文密钥写入提示词、项目清单或交付物。请求标识包含包名、版本、渠道；`DO_NOT_TRACK=1` 关闭额外来源字段，但不等于授权过程不发送必要设备信息。

## 批准流程

1. 素材准备：本地 PNG/JPEG，或用户明确允许下载后用 `project.py snapshot URL OUTPUT.png` 生成本地快照。快照不发生成任务；远端图片 URL 不直接进入收费生成。
2. 不带提交参数运行生成命令，展示完整提示词、素材、规格、数量与费用。预览文件保存摘要、批准快照与凭证哈希，不保存密钥或大体积图片编码。
3. `--dry-run` 仅离线检查，不读取凭证，不联网，不创建预览编号。
4. 用户确认当前预览后，给同一命令追加 `--submit-approved REVIEW_ID`。参数、素材内容、估算或账号变化会使批准失效。
5. 每个“集／镜／版本／阶段”固定 state。用 `project.py link-task` 登记后再执行；不得换路径盲目重试收费生成。

批准仍由宿主依据用户真实同意执行，命令参数不能证明用户在聊天里真的同意。项目登记与生成参数关联需要助手核对，不宣称实现了不可绕过的项目级收费网关。

## 持久化与恢复

先落盘 `prepared` 提交意图，再消耗批准，再将状态设为 `submission_unknown`，最后发 POST。

- `prepared`：确定未开始 POST；collect 返回 `not_submitted`。原记录保留，用户明确同意新版本后可用新 state；不删除记录后重发。
- `submission_unknown`：可能已发送，可能仅在 POST 前中断；无法单凭本地状态断言。只用原 external ID 查单，不自动重发。
- 有 task_id：查询原任务；最新终态、费用字段和检查时间写回记录。
- 成功并下载：保存本地文件路径、SHA256、下载时间。下载未完成时不标为交付。
- 手工 `--task-id`：要求候选回显匹配外部任务号，否则拒绝自动关联。旧版缺外部编号记录须人工核对。
- 同 state 的第二次 POST 被阻止；新 state 仍可能创建新的付费任务，不是全账号 exactly-once。

```bash
python3 scripts/studio.py collect --state my-drama/work/e01-s01-video-v1.json --wait 60 --output my-drama/media/e01-s01-v1.mp4
python3 scripts/studio.py cancel-review --state my-drama/work/e01-s01-video-v1.json
```

取消只适用于未提交预览，不取消服务端任务。阶段依赖上游成品时，先下载并检查上游，再预览下游。回执无扣量时写“待账单核对”。

## 下载与边界

只允许无凭证的 HTTPS 默认端口、公网解析地址，每跳重新检查，最多 5 跳；默认总媒体 1 GiB、300 秒预算、有限重试；快照限制 30 MiB。结果仅接收 PNG/JPEG/MP4 文件签名，排他原子发布，不覆盖下载中途出现的同名文件。

公网 DNS 检查不是 DNS 绑定／完整 SSRF 沙箱；系统 DNS 与单次 socket 操作可能影响总时限精度。优先可信官方 CDN／稳定对象地址，宿主仍需限制不可信来源。下载不携带 API Bearer。协议和媒体签名检查不等于无恶意媒体证明。

现有生成入口只有 image／animate／omni-shot，没有 remix。服务端接口 schema、默认声音与费率需官方资料及另行授权的真实 API 测试核实。

官方计费参考入口：https://kling.ai/document-api/productBilling/billingMethod
