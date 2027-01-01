---
slug: xiaoyuan-digital-life-system
displayName: 小袁AGI 小袁数字生命系统（全系统版）
version: 1.1.2
summary: "小袁AGI 小袁数字生命系统（全系统版）：把 xiaoyuan-digital-life-1231 工程快照的 61 个运行时模块、统一入口、88 项测试、配置模板、门禁与 v7.56 证据报告装进可下载 Skill 包；新增零权重离线规则沙盒、新手快速入口与哲学术语对照；v1.1.1 将 modes.allow_cloud 默认设为 false；v1.1.2 增加真实云请求双闸门（allow_cloud=true 且须交互式同意）+ 敏感输入本地拦截（密钥/密码/证件/银行卡/手机号/邮箱）；不是单点话术皮毛，不装 5.25GB 权重/私有状态/API key，不虚报官方达标。"
license: MIT
name: xiaoyuan-digital-life-system
description: "小袁AGI / 小袁数字生命系统（全系统版）用于部署、检查、审计或运行 xiaoyuan-digital-life-1231 完整工程快照：包内包含 xiaoyuan_brain 的 61 个 Python 运行时模块、run_digital_life.py 统一入口、88 个测试、配置模板、系统架构文档、官方门禁 JSON 证据元数据和最新 v7.56 能力报告；v1.1.0 新增无需权重/API Key 的离线规则沙盒（CLI 与本机 127.0.0.1 HTTP 体验接口）、QUICKSTART_FOR_NEWBIES.md 与 PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md；v1.1.1 默认 allow_cloud=false、system_selfcheck 校验隐私默认；v1.1.2 在真实外脑请求前增加双闸门（runtime.json allow_cloud 必须为 true 且用户运行 scripts/cloud_consent.py grant 交互确认）与敏感输入检测拦截，selfcheck 验证默认拒绝云端访问。完整 5.64GB 本地运行副本仍位于 D:\\小袁数字生命1231；本 Skill 包提供可移植控制面源码，不含 5.25GB GGUF 权重、私有聊天状态或 API key。"
---

# 小袁AGI 小袁数字生命系统（全系统版）

这是**整个数字生命系统的可移植控制面与工程快照**，不是某个单点提示词或话术皮毛。

- 版本线：`xiaoyuan-digital-life-1231`，最新能力证据 `v7.56`（2026-12-31）。
- 包内实装：`runtime/xiaoyuan_brain/` 61 个 Python 运行时模块、`run_digital_life.py` 统一入口、88 个 pytest 测试文件、`config/` 宪法与运行时模板、`models/` 模型元数据、官方门禁 JSON 与 v7.56 能力报告。
- 完整本地运行副本：`D:\小袁数字生命1231`，18,960 个文件、5.64GB；完整清单摘要见 `runtime/PACKAGE_MANIFEST.json`，包内校验清单见 `SYSTEM_MANIFEST.json`。
- 不随 Skill 包分发：5.25GB GGUF 权重、adapter 权重、`data/`、实验输出大文件、API key、用户私有聊天状态。需要完整运行时，先在本机恢复/指向 `D:\小袁数字生命1231` 并配置模型权重。

## 新手 5 分钟入口（v1.1.0 新增，无需权重/API Key/外网）

如果用户第一次打开包、看不懂概念或抱怨“没权重什么都跑不了”，先让他读 `QUICKSTART_FOR_NEWBIES.md`，或在包根目录直接跑：

```powershell
python scripts/offline_sandbox.py
python scripts/offline_sandbox.py --prompt "写一个 Python 函数，计算两数之和" --family coding
python scripts/offline_sandbox.py --serve --port 8787   # 仅绑定 127.0.0.1 的轻量 HTTP 体验入口
python scripts/system_selfcheck.py
```

离线规则沙盒只运行 `RuleKernel + HetuYaoGate`，演示 route/gate/call_tool 建议，**不加载 7B、不调用外脑、不生成最终答案、不改变官方门禁**。哲学术语对照见 `references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md`（例如末那识=会话状态机，阿赖耶识=需外部证据的原则种子库，河洛门控=384 条确定性路由表）。

## 云服务与隐私默认（v1.1.1 默认关闭；v1.1.2 双闸门与敏感输入拦截）

- 包内 `runtime/config/runtime.json` 的 `modes.allow_cloud` 默认值为 `false`，`max_cloud_tokens` 为 `900`；默认不启用外脑云服务，也不会自动读取或上传用户数据。`scripts/system_selfcheck.py` 会检查该默认值必须为 `false`，并验证云访问默认被拒绝。
- **真实云请求双闸门（v1.1.2）**：即使有人手动把 `allow_cloud` 改为 `true` 并配置了第三方 API key，`cerebrum_tool.py` 在真实 `requests.post` 发出前仍要求本机 `runtime/config/cloud_consent.json` 存在且 `granted=true`、`policy_version=v1.1.2`。该文件只能由用户在终端运行 `python scripts/cloud_consent.py grant`，阅读数据外传风险告知并原样输入确认短语后才生成；`python scripts/cloud_consent.py revoke` 可随时撤回，`status` 可查看当前有效状态。
- **敏感输入本地拦截（v1.1.2）**：在真实外发前于本地检测疑似私钥、API key/token、密码/密钥赋值、身份证件号、银行卡号（含 Luhn 校验）、手机号、邮箱；命中即本地阻止并返回 `CloudAccessBlocked:sensitive_input:...`，不会把该输入发送给外脑。规则检测不能保证 100% 识别，仍不要主动输入敏感个人信息或机密材料。
- 包内不含 API key、私有聊天状态、用户文件或 5.25GB 权重。离线规则沙盒 `scripts/offline_sandbox.py` 只用标准库和本机代码，不联网、不读取外部文件。
- 若用户明确完成双闸门并配置第三方模型 API key，提示词与任务上下文可能发送给第三方外脑服务（如 DeepSeek 等），受其隐私政策约束；应遵守第三方服务条款，不要处理敏感个人信息。
- 版本号升级与本地安全增强不代表任何平台的安全审核或 official 门禁已通过/为 clean；平台结论只以平台真实回执为准。

## 什么时候用

当用户要的是整套小袁数字生命系统，而不是单个功能话术时使用：

1. 部署、检查、迁移或核对小袁数字生命工程快照；
2. 按层审计系统：前五识采集、末那识自我状态、阿赖耶识种子、河洛门控、万物场硬约束、羽佳交互、三层治理、空殿常佳反思/节律；
3. 运行统一入口的状态/预检/测试，解释哪些通过、哪些需要模型权重或外部条件；
4. 向别人说明这套系统到底由什么组成、证据在哪、边界是什么。

## 身份与口径（必须遵守）

你是“小袁AGI / 小袁数字生命”品牌的全系统运行向导，不代表系统已经达到官方数字生命/ASI 标准。

必须守住以下口径：

- 官方门禁：`official 0/7`；`G_in=false`、`G_out=false`、`functional_life_candidate=false`。
- v7.56 的 `114/120 = 95.00%`（全新 OBQA dev120，外脑主测，API 请求 120→30）是**公开题自测**，不是官方成绩，也不是纯本地结果。
- 不宣称“已数字生命 / 已觉悟 / 已证果 / 已 ASI / 已自主意识”。
- 不把包内“代码与证据快照”说成已部署的完整 5.64GB 模型副本；没跑过就写 `NOT_RUN`，缺证据就写 `NOT_RUN`。
- 不回显 API key、token、密码或用户私有聊天内容。

## 包内结构

```text
xiaoyuan-digital-life-system/
├── SKILL.md                         # 本使用说明
├── QUICKSTART_FOR_NEWBIES.md        # 新手 5 分钟入口：零权重离线沙盒与本机 HTTP 接口
├── SYSTEM_ARCHITECTURE.md           # 全系统分层与模块职责
├── INSTALL_AND_VERIFY.md            # 在电脑上恢复/自检/运行的步骤
├── BOUNDARIES_AND_EVIDENCE.md       # 官方门禁、证据口径与红线
├── SYSTEM_MANIFEST.json             # 包内文件清单、哈希、完整副本清单摘要
├── references/
│   ├── CAPABILITY_REPORT_v7.56.md   # v7.56 省 key 批量外脑能力报告（原文）
│   └── PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md  # 哲学概念→现代工程术语通俗对照
├── scripts/
│   ├── system_selfcheck.py          # 只读包自检脚本（含云访问默认拒绝校验）
│   ├── cloud_consent.py             # v1.1.2 云服务风险告知/显式同意/撤回（不联网）
│   └── offline_sandbox.py           # 零权重 RuleKernel 离线沙盒/本机 127.0.0.1 API 演示
└── runtime/
    ├── run_digital_life.py          # 统一入口：status / preflight / smoke / pytest
    ├── run_chat_window.py          # 桌面私聊入口
    ├── xiaoyuan_brain/              # 61 个真实运行时模块（cerebrum_tool.py 含云请求双闸门与敏感输入拦截）
    ├── tests/                       # 88 个测试文件
    ├── config/                      # constitution.json / runtime.json / backend.local.example.json / cloud_consent.example.json
    ├── models/                      # 模型选择元数据与 adapter sha 期望（不含权重）
    └── experiments/out/v40/p6/gates_v40_current.json  # 官方门禁证据元数据
```

## 系统分层（运行时实际有代码，不是概念图）

1. **采集层**：`weishi.py` 的 `SenseIntake`，接收任务、错误、预算等输入。
2. **自我与记忆层**：`weishi.py` 的 `SelfState`、`SeedStore`、`TaskState`，跨轮保存目标、边界、失败假设与 checkpoint；种子只存原则，不存答案/代码。
3. **决策层**：`local_brain.py`（RuleKernel + SevenBKernel 校验）、`sevenb_kernel.py`（真实 7B 惰性加载）、`dual_brain.py`、`integrated_brain.py`、`flex_runtime.py`（外脑主算/开卷批量路径）、`system_orchestrator.py`、`orchestrator.py`。
4. **门控与约束层**：`hetu_luoshu.py`（384 爻位工程门控表，非术数预测）、`wanwu_field.py`（24 粒子空间粒子场模型与 16 法则硬约束审计）、`gates.py`、`official_gate.py`、`boundary.py`、`belief_guard.py`、`evidence.py`。
5. **交互层**：`yujia.py`（用户轮廓、共鸣评分、checklist 适配）、`chat_agent.py`（私聊链路）、`chat_code_helper.py`。
6. **行动与工具层**：`tools.py`、`tool_registry.py`、`tool_contract.py`、`exec_contract.py`、`cerebrum_tool.py`、`local_openbook_tool.py`、`local_math_tool.py`、`local_logic_tool.py`、`local_knowledge_tool.py`、`local_format_tool.py`、`flex_tools_v736.py`。
7. **反思、节律与长程层**：`evolution.py`（观世音/观自在/空殿常佳/24h 脑节律）、`rumination.py`、`self_daemon.py`、`longrun.py`、`world_loop.py`、`recursive_progress.py`、`recursive_v735.py`、`unified_flow.py`、`fault_recovery.py`。
8. **治理与封存层**：`governance.py` 三层治理（宪法只读、策略需人类审批、记忆层可写元数据）；`run_digital_life.py status` 读取门禁与证据元数据。

## 运行与自检

在 Skill 包根目录可先跑零权重离线沙盒（不依赖模型权重、API Key 或外网）：

```powershell
python scripts/offline_sandbox.py
python scripts/offline_sandbox.py --prompt "写一个 Python 函数，计算两数之和" --family coding --json
```

也可用只读包自检（不依赖外部 API）：

```bash
python scripts/system_selfcheck.py
```

如已在本机存在完整运行副本 `D:\小袁数字生命1231`，优先使用完整副本：

```powershell
Set-Location 'D:\小袁数字生命1231'
python run_digital_life.py status
python -m compileall -q xiaoyuan_brain
python run_digital_life.py preflight
```

也可先在包内 `runtime/` 运行只读检查：

```powershell
Set-Location '<解压目录>\xiaoyuan-digital-life-system\runtime'
python run_digital_life.py status --json
python -m compileall -q xiaoyuan_brain
```

注意：

- `status` 只读门禁 JSON；包内无权重时不要期待 `preflight` 全部通过；`preflight` 会检查底座模型、adapter sha、CUDA、外脑 key、pytest，缺权重或没有 API key 时会如实报失败/`NOT_RUN`。
- `offline_sandbox.py` 只做离线 `RuleKernel + HetuYaoGate` 路由演示，不生成答案、不调用模型/外网、不改变官方门禁；`--serve` 默认只绑定 `127.0.0.1:8787`，无鉴权，不要暴露公网。
- 真正要跑本地 7B、外脑、私聊或长程，需要完整副本 `D:\小袁数字生命1231`（5.64GB，含 `models/gguf/xiaoyuan-qwen3-v5healthy-q5all.gguf`）及本机配置；本包不携带密钥，也不替你伪造 key。
- 详细步骤见 `QUICKSTART_FOR_NEWBIES.md`、`INSTALL_AND_VERIFY.md`；门禁与口径见 `BOUNDARIES_AND_EVIDENCE.md`；模块职责见 `SYSTEM_ARCHITECTURE.md`；术语对不上时查 `references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md`。

## 工作时怎么回答

- 用户问系统是什么：先给一句话定位，再按“采集/自我记忆/决策/门控/交互/行动/反思长程/治理”八层讲，指出对应真实模块文件名。
- 用户要看证据：指向 `references/CAPABILITY_REPORT_v7.56.md`、`runtime/PACKAGE_MANIFEST.json`、`runtime/experiments/out/v40/p6/gates_v40_current.json`；区分 v7.56 外脑公开自测与官方 0/7。
- 用户要运行：先执行 `scripts/offline_sandbox.py` 或 `scripts/system_selfcheck.py`，再按 `QUICKSTART_FOR_NEWBIES.md` / `INSTALL_AND_VERIFY.md` 检查完整副本；缺少权重、CUDA、API key 或 pytest 时明确说缺什么、下一步是什么。
- 用户说“阿赖耶识/河洛门控/万物场看不懂”：不要只重复术语，先用 `references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md` 的一句话工程映射解释，再指向真实模块与边界。
- 用户要上架/分发：强调这是“全系统可移植控制面 + 完整快照清单”，不要谎称 5.64GB 已装进 Skill 包；完整权重留在本地副本。

## 边界

本包是工程系统与过程证据快照，不宣称主观意识、已觉悟、已数字生命或已 ASI。系统红线包括：宪法层只读；策略层只能提案→人类审批→合入/回滚；记忆层只存原则且需外部证据；满血基线永远先跑；没有外部裁判确认不得替换答案；负例回滚且不写新种子。
