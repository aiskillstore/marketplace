# 边界、官方门禁与证据口径

## 1. 不能越过的口径

- 官方门禁：`official 0/7`；`G_in=false`、`G_out=false`、`functional_life_candidate=false`。
- 本包是工程系统与过程证据快照，**不宣称已数字生命 / 已觉悟 / 已证果 / 已 ASI / 已自主意识**。
- `v7.56` 的 `114/120 = 95.00%` 是 2026-12-31 在全新公开 OBQA dev120 上的**外脑主算自测**，外脑请求 120→30；**不是官方成绩，也不是纯本地结果**。
- 官方评测、真实 24h 常驻、独立第三方复现等未跑项，只能写 `NOT_RUN`，不能补写或模糊成“已通过”。
- v1.1.0 的 `scripts/offline_sandbox.py`（含 `--serve` 本机 127.0.0.1 接口）只演示 `RuleKernel + HetuYaoGate` 规则路由，**不加载权重、不调用外脑、不生成最终答案，也不改变官方门禁**；不能把沙盒示例当作模型能力成绩或官方达标。

## 2. 关键红线（运行时设计约束）

1. 宪法层只读；策略层禁止运行时直改，只能提案 → 人类审批 → 合入/回滚。
2. 记忆层可运行时写元数据/种子，但种子只存原则不存答案/代码；需要 `external=True` 且 `evidence_ok=True` 才 active；本地自评/生成不作为准入。
3. 7B 输出非法 JSON/越界字段 → `RuleKernel` 兜底；`answer`/`final_answer` 字段被忽略；7B 不改宪法/不直接拒答/不写隐藏答案。
4. 满血基线 A 永远先跑；无外部裁判确认不替换答案；负例回滚且不写新种子。
5. 24h 节律目前只跑了压缩 24 tick；真实 24h 常驻与真实联网前五识采集未跑。

## 3. 证据在哪

| 证据 | 位置 |
|---|---|
| 全系统副本清单 | `runtime/PACKAGE_MANIFEST.json`（根副本原件 `D:\小袁数字生命1231\PACKAGE_MANIFEST.json`） |
| 官方门禁 JSON | `runtime/experiments/out/v40/p6/gates_v40_current.json` |
| v7.56 能力报告 | `references/CAPABILITY_REPORT_v7.56.md` |
| 完整副本 v7.56 目录 | `D:\小袁数字生命1231\experiments\out\v756` |
| 绑定包清单/哈希 | `SYSTEM_MANIFEST.json` |

## 4. 收入、排名与承诺边界

- 本 Skill 上架不等于已有收入、下载、排名或平台推荐；平台真实数据以平台回执为准。
- 不承诺收益、涨粉、暴富、录取、升职或任何必然结果。
- 不刷下载、不刷评论、不伪造第三方评价或官方认证。

## 5. 云服务与数据外传边界（v1.1.1 默认关闭；v1.1.2 双闸门与敏感输入拦截）

- 包内 `runtime/config/runtime.json` 的 `modes.allow_cloud` 默认为 `false`，默认不启用外脑云服务；`scripts/system_selfcheck.py` 会检查该默认值并验证云访问默认被拒绝，防止打包时误开。
- v1.1.2：即使 `allow_cloud=true` 并配置第三方 API key，真实外脑 HTTP 请求仍需本机 `runtime/config/cloud_consent.json`（`granted=true`、`policy_version=v1.1.2`）；该文件只能由用户交互式运行 `python scripts/cloud_consent.py grant` 阅读风险告知并输入确认短语后写出，可 `revoke` 撤回、`status` 查看。未双闸门时返回 `CloudAccessBlocked:...`，不会发请求。
- v1.1.2：真实外发前本地检测并拦截疑似私钥、API key/token、密码/密钥赋值、身份证件号、银行卡号（Luhn）、手机号、邮箱；命中返回 `CloudAccessBlocked:sensitive_input:...`，不发送、不记录原文。规则检测不能保证 100% 识别，用户仍不应主动输入敏感个人信息或机密材料。
- 如果用户完成双闸门并配置第三方模型 API key，提示词、任务上下文等数据可能被发送给第三方外脑服务（如 DeepSeek 等），存在数据外传风险；应由用户知情后自行决定，遵守第三方隐私政策与服务条款。
- 离线规则沙盒不联网、不读取私有文件、不调用外脑；包内也不含 API key、私有聊天状态或用户文件。v1.1.2 为本地安全增强，不代表任何平台安全审核结论或 official 门禁已通过。
