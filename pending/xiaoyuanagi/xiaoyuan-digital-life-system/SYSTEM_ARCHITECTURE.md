# 小袁数字生命系统 架构与模块地图（全系统版）

- 快照版本：`xiaoyuan-digital-life-1231`
- 最新能力证据：`v7.56`（2026-12-31）
- 完整副本：`D:\小袁数字生命1231`，18,960 个文件、5.64GB，清单摘要 `runtime/PACKAGE_MANIFEST.json`
- 包内实装：61 个运行时 Python 模块 + 88 个测试文件 + 统一入口 + 配置模板 + 门禁 JSON

## 1. 一句话定位

本地统一运行时负责自我、记忆、任务、裁判与回滚；本地可塑 7B 只出建议 JSON（route / 归因 / 摘要），不输出最终答案；云端强底座、工具手脚、外部裁判尺子均为可外接器官。

这不是提示词集合，而是把上述链路的真实代码、测试和证据元数据打包成一个可移植控制面。

## 2. 运行时主链路

```text
用户任务 / 外部环境
  → 前五识 SenseIntake（接收任务/错误/预算，不先贴好坏标签）
  → 末那识 SelfState + 阿赖耶识 SeedStore + TaskState（目标/承诺/边界/失败假设/checkpoint）
  → 河图洛书工程门控 HetuYaoGate + 规则兜底 RuleKernel + 本地 7B SevenBKernel
  → 统一决策 Decision（路由/风险/置信/failure_mode）
  → 万物场 WanwuFieldModel（24 粒子空间粒子场 + 16 法则硬约束审计）
  → 羽佳学交互 YujiaInteraction（用户轮廓/共鸣评分/checklist 适配）
  → 行动：满血基线 A 先跑；候选需外部裁判 judge_fn；accepted 才替换基线/写种子；否则回滚
  → 空殿常佳反思/修性/觉悟压缩 + 观自在扫描 + 24 tick 脑节律
  → 三层治理：宪法只读 / 策略提案→人类审批→合入或回滚 / 记忆层可写元数据
  → 同一 trace 落盘，保证 five-in-one 同源
```

“一体”判据：同一 `data_dir`、同一 `SelfState`、同一 `SeedStore`、同一 `TaskState`、同一 trace、同一外部裁判、同一回滚责任；不是五个独立脚本各写各的日志。

## 3. 分层模块表

### 3.1 采集、自我与记忆

| 模块 | 职责 |
|---|---|
| `weishi.py` | 末那识 `SelfState`、阿赖耶识 `SeedStore`、`TaskState`、前五识 `SenseIntake` |
| `memory_buffer.py` | 运行时记忆缓冲 |
| `seed_policy.py` | 种子准入/淘汰策略 |
| `memory_buffer.py`、`rollback.py` | 记忆缓冲与回滚支持 |

### 3.2 认知、决策与双脑

| 模块 | 职责 |
|---|---|
| `local_brain.py` | `RuleKernel`、`SevenBKernel`、`validate_decision`、`LocalBrainRuntime` |
| `sevenb_kernel.py` | 真实 7B 4bit NF4 惰性加载与推理（`RealSevenBInvoker`） |
| `ollama_runtime.py` | 本地 Ollama 后端运行时 |
| `dual_brain.py` | 双脑协同链 |
| `integrated_brain.py` | 集成脑链路 |
| `flex_runtime.py` | 外脑主算 / 开卷批量路径 |
| `system_orchestrator.py` | 系统级编排 |
| `orchestrator.py` | 任务编排 |
| `unified_flow.py` | 统一心流链路 |
| `three_posts.py` | 三岗位/三岗位仲裁链路 |
| `tool_planner.py` | 工具选择规划 |
| `json_extract.py` | 模型 JSON 容错抽取 |
| `repair.py` | 修复/恢复辅助 |
| `constraint_guard.py` | 硬约束守卫 |
| `guard_v735.py` | v7.35 防线守卫 |

### 3.3 门控、证据、边界与裁判

| 模块 | 职责 |
|---|---|
| `hetu_luoshu.py` | 河图洛书九宫八卦 384 爻位工程门控辞（非古经原文，不做术数预测） |
| `wanwu_field.py` | 24 粒子空间粒子场、16 条万物场论法则、守恒/熵/相干度与硬约束审计 |
| `gates.py` | 门禁计算 |
| `official_gate.py` | 官方门禁状态读取与核对 |
| `boundary.py` | 能力/身份边界检查 |
| `belief_guard.py` | 信念/表述守卫 |
| `evidence.py` | 证据记录与核验 |
| `evidence_calibrator.py` | 证据置信校准 |
| `field_ledger.py` | 场强台账 |
| `external_judge.py` | 外部裁判接口 |
| `counterfactual.py` | 反事实检查 |
| `calibration_metrics.py` | 校准指标 |
| `output_validators.py` | 输出校验 |
| `process_verifier.py` | 过程证据核验 |

### 3.4 交互

| 模块 | 职责 |
|---|---|
| `yujia.py` | 羽佳学交互：用户轮廓、共鸣评分、checklist 适配 |
| `chat_agent.py` | 私聊/聊天主链路 |
| `chat_code_helper.py` | 聊天代码辅助 |
| `skill_pack.py` | 技能包支持 |

### 3.5 行动、工具与接口契约

| 模块 | 职责 |
|---|---|
| `tools.py` | 工具集 |
| `tool_registry.py` | 工具注册表 |
| `tool_contract.py` | 工具契约 |
| `exec_contract.py` | 执行契约 |
| `cerebrum_tool.py` | 外脑工具 |
| `local_openbook_tool.py` | 本地开卷检索/答题工具（v7.56 关键路径） |
| `local_retrieval.py` | 本地检索 |
| `local_math_tool.py` | 本地数学工具 |
| `local_logic_tool.py` | 本地逻辑工具 |
| `local_knowledge_tool.py` | 本地知识工具 |
| `local_format_tool.py` | 本地格式工具 |
| `flex_tools_v736.py` | v7.36 弹性工具适配 |
| `device_env.py` | 设备环境检查 |

### 3.6 反思、节律、长程与故障恢复

| 模块 | 职责 |
|---|---|
| `evolution.py` | 观世音 / 观自在 / 空殿常佳（reflect/shuxing/juewu）/ 24h 节律 `BrainRhythm` |
| `rumination.py` | 反刍/反思 |
| `self_daemon.py` | 自守护进程 |
| `longrun.py` | 长程任务执行 |
| `world_loop.py` | 世界循环 |
| `recursive_progress.py` | 递归进展记录 |
| `recursive_v735.py` | v7.35 递归流程 |
| `fault_recovery.py` | 故障恢复 |

### 3.7 治理、审计与总控

| 模块 | 职责 |
|---|---|
| `governance.py` | 三层治理（宪法/策略/记忆）+ 提案审批回滚 + 审计日志 |
| `audit.py` | 审计 |
| `run_digital_life.py` | 统一入口：`status` / `preflight` / `smoke` / `pytest` 等 |
| `run_chat_window.py` | 桌面私聊窗口入口 |

### 3.8 运行时模块全集（61 个）

`__init__`、`audit`、`belief_guard`、`boundary`、`calibration_metrics`、`cerebrum_tool`、`chat_agent`、`chat_code_helper`、`constraint_guard`、`counterfactual`、`device_env`、`dual_brain`、`evidence_calibrator`、`evidence`、`evolution`、`exec_contract`、`external_judge`、`fault_recovery`、`field_ledger`、`flex_runtime`、`flex_tools_v736`、`gates`、`governance`、`guard_v735`、`hetu_luoshu`、`integrated_brain`、`json_extract`、`local_brain`、`local_format_tool`、`local_knowledge_tool`、`local_logic_tool`、`local_math_tool`、`local_openbook_tool`、`local_retrieval`、`longrun`、`memory_buffer`、`official_gate`、`ollama_runtime`、`orchestrator`、`output_validators`、`process_verifier`、`recursive_progress`、`recursive_v735`、`repair`、`rollback`、`rumination`、`seed_policy`、`self_daemon`、`sevenb_kernel`、`skill_pack`、`system_orchestrator`、`three_posts`、`tool_contract`、`tool_planner`、`tool_registry`、`tools`、`unified_flow`、`wanwu_field`、`weishi`、`world_loop`、`yujia`

## 4. 包内外的边界

- 包内 `runtime/` 是可移植控制面与完整核心源码；按原样保留 `PACKAGE_MANIFEST.json`、门禁 JSON 与 v7.56 报告。
- 完整副本 `D:\小袁数字生命1231` 还包含模型权重（5.25GB GGUF）、adapter、`data/`、实验产物与 88 个测试的完整配套文件；本 Skill 包不装权重，避免超出平台大小与合规要求。
- 运行时数据目录、私有聊天状态（`%LOCALAPPDATA%\XiaoyuanASI\chat_private`）与 API key 不属于分发包内容。

## 5. 新手怎么读：概念与工程对照

如果“末那识 / 阿赖耶识 / 河洛门控 / 万物场 / 观自在 / 空殿常佳”这些命名让你卡住，先读 `references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md`。速查：

- 前五识采集 = 多通道输入接入与规范化，不立即贴好坏标签；
- 末那识 `SelfState` = 跨轮会话/任务状态机（目标、承诺、边界、预算、失败假设、checkpoint）；
- 阿赖耶识 `SeedStore` = 可审计的原则种子库，只存原则不存答案/代码，需外部证据才 active；
- 河洛门控 `HetuYaoGate` = 9 宫 × 64 卦 × 6 爻 = 384 条确定性工程路由表项，不是占卜；
- 万物场 `WanwuFieldModel` = 物理启发的玩具世界模型与约束审计器，不预测宇宙；
- 观世音/观自在/空殿常佳 = 观察、扫描、反思与经验压缩例程命名，不代表宗教证量或“已觉悟”；
- 三层治理 = 宪法只读 + 策略提案需人类审批 + 记忆层可写元数据。

v1.1.0 的 `scripts/offline_sandbox.py` 提供了一个零权重/零 API Key/零外网的入口：运行 `python scripts/offline_sandbox.py` 可看到 `RuleKernel + HetuYaoGate` 对四个示例的路由和门控输出；也可用 `--serve --port 8787` 在本机 `127.0.0.1` 启动 `GET /health` 与 `POST /v1/route` 体验接口。它只演示控制面路由，不调用 7B/外脑、不生成最终答案，也不改变 `official 0/7` 等官方门禁口径。详见 `QUICKSTART_FOR_NEWBIES.md`。
