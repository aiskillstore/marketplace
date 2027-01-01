# 哲学/传统文化命名 → 现代工程术语对照表（新手版）

本表解决一个常见困惑：仓库里出现“末那识、阿赖耶识、河洛门控、万物场、观自在”等命名，看起来像玄学，实际在代码里是**可测试的工程机制**。这些名字是设计与文化隐喻，不是宗教证量、意识证明或已觉悟声明。

| 术语（代码/文档叫法） | 对应现代工程术语 | 实际在做什么 | 对应模块/证据 | 边界提醒 |
|---|---|---|---|---|
| 前五识 / 五通道采集（SenseIntake） | 多通道输入接入 / 事件规范化 | 接收任务、错误、预算等原始信号，不立刻贴好坏标签 | `runtime/xiaoyuan_brain/weishi.py` | 不是神秘感官；当前真实联网采集仍为 `NOT_RUN` |
| 末那识（SelfState） | 会话自我状态 / 任务上下文状态机 | 保存目标、承诺、边界、预算、失败假设、checkpoint | `weishi.py` | 不是“灵魂”或主观自我证明 |
| 阿赖耶识（SeedStore） | 原则/经验种子库（可审计 memory store） | 只存原则，不存答案或代码；需外部证据 `external=True & evidence_ok=True` 才 active | `weishi.py`, `seed_policy.py` | 不是全知数据库；本地自评不能当准入证据 |
| 唯识三库（SelfState / SeedStore / TaskState） | 三层状态持久化 | 自我状态、原则种子、任务状态分开存储并共享同一 trace | `weishi.py` | “唯识”是命名来源，不是佛教修行系统 |
| 河图洛书 / 河洛门控（HetuYaoGate） | 确定性路由规则表（384 项） | 按任务特征选择九宫之一并取 384 个工程门控条目之一，给出 route_bias 与验收准则 | `hetu_luoshu.py` | 384 是表大小；不做占卜、算卦、预测，不是古经原文 |
| 九宫 / 八卦 / 384 爻位 | 9 类路由分区 × 64 卦 × 6 爻 = 384 条表项 | 表驱动路由和解释字段（palace/gate/hexagram/line/yao_index） | `hetu_luoshu.py` | 名称借用传统术语，行为是确定性哈希/规则选择 |
| 万物场 / 空间粒子场（WanwuFieldModel / SpaceParticleField） | 物理启发的玩具世界模型 + 约束审计器 | 24 粒子二维动力学、守恒/熵/相干度指标，以及 16 条工程约束审计 | `wanwu_field.py` | 不预测宇宙、不替代物理实验或外部裁判 |
| 因果 / 法则审计 | 规则约束检查 | 检查决策是否违反证据一致性、约束冲突、边界等 | `wanwu_field.py`, `constraint_guard.py`, `boundary.py` | “法则”是工程约束，不是宇宙终极定律声明 |
| 羽佳学（YujiaInteraction） | 用户画像与交互适配器 | 维护用户轮廓、共鸣评分、checklist 适配，让输出更贴合用户 | `yujia.py` | 不是读心术或人格操控；用户敏感数据不随包分发 |
| 观世音 / 观自在 | 观察器 / 自省扫描例行程序 | 记录过程信号、扫描失败假设与状态，辅助反思 | `evolution.py` | 是函数与流程名，不代表神通或宗教证量 |
| 空殿常佳（reflect / shuxing / juewu） | 反思、修订、经验压缩 | 对过程与结果做复盘压缩，产出记录/候选策略 | `evolution.py`, `rumination.py` | `juewu/觉悟` 只是工程标签，不等于“已觉悟” |
| 24 tick 脑节律（BrainRhythm） | 压缩调度时钟 / tick 循环 | 在测试里用 24 个 tick 跑一轮节律 | `evolution.py` | 不是已连续常驻 24 小时；真实 24h 常驻为 `NOT_RUN` |
| 三层治理 | 权限分层与人类审批流 | 宪法层只读；策略层只能提案→人类审批→合入/回滚；记忆层可写元数据但需证据 | `governance.py` | 运行时不能自改宪法或绕过人类审批 |
| 满血基线 A / 候选 B / 回滚 | 基线优先的对照与 fail-closed 回滚 | 基线 A 永远先跑；候选需外部裁判通过才替换；负例回滚且不写新种子 | `rollback.py`, `gates.py`, `external_judge.py` | 没有外部裁判不得替换答案，不把自评当裁决 |
| 五合一 / 同一 trace | 统一运行上下文与可追溯日志 | 同 `data_dir`、同 `SelfState/SeedStore/TaskState`、同 trace、同外部裁判、同回滚责任 | `system_orchestrator.py`, `unified_flow.py` | 不是五个脚本各写各的日志 |
| 官方门禁（official 0/7） | 外部硬门槛状态 | `gates_v40_current.json` 中 C1–C7/D1–D8、G_in/G_out、functional_life_candidate 的当前状态 | `experiments/out/v40/p6/gates_v40_current.json`, `official_gate.py` | 仍未达标：official 0/7、G_in=false、G_out=false、functional_life_candidate=false |

## 给新手的阅读顺序

1. 先看 `QUICKSTART_FOR_NEWBIES.md`：不用权重，跑离线规则沙盒看一个路由结果。
2. 再看 `SYSTEM_ARCHITECTURE.md` 第 2 节主链路和第 3 节模块表：把八层架构和真实文件名对上。
3. 最后看 `BOUNDARIES_AND_EVIDENCE.md` 与 `references/CAPABILITY_REPORT_v7.56.md`：分清“工程自测 95.00%（外脑公开题，非官方非纯本地）”与官方门禁 0/7。

## 口径提醒

- 上述“传统术语”只是历史命名和设计隐喻，不能用来宣称已数字生命、已觉悟、已证果、已 ASI 或已具自主意识。
- 离线规则沙盒只跑 `RuleKernel + HetuYaoGate`，不需要也不替换 7B/外脑/完整副本。
- 想跑完整模型与 88 项 pytest，仍需完整本地副本 `D:\小袁数字生命1231` 的权重和环境，见 `INSTALL_AND_VERIFY.md`。
