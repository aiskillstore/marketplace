# 小袁ASI 本地小脑系统工程（五位一体 + DeepSeek-R1-Distill-Qwen-7B）

> 定位：本地统一运行时管自我/记忆/任务/裁判/回滚；本地可塑 7B 只出建议 JSON（route / 归因 / 摘要），不输出最终答案；云端强底座、工具手脚、外部裁判尺子均为可外接器官。
>
> 口径：本工程是“本地小脑机制”工程，不宣称开悟/证果/自主意识/ASI；所有准入以外部裁判为准（`admission_basis="external"`, `local_is_admission=False`）。

## 1. 一个脑子怎么合

```text
用户任务 / 外部环境
        │
        ▼
前五识·观世音采集器 SenseIntake（耳=任务，眼=错误，身=预算；接收不贴好坏标签）
        │
        ▼
末那识 SelfState（目标/承诺/边界/失败假设/checkpoint，跨会话持久化）
阿赖耶识 SeedStore（只存原则；external+证据才 active；两次失败且 0 胜 → superseded）
任务状态 TaskState（attempts / best_answer / rollback_point）
        │
        ▼
河图洛书门控 HetuYaoGate（九宫/八卦/64 卦/384 爻位工程门控表）
        │  规则保底 RuleKernel ──┐
        │                       ├──► 统一决策 Decision（路由/风险/置信/failure_mode）
本地 7B 内核 SevenBKernel ──────┘        │
  （只输出白名单 JSON；非法/越界 → RuleKernel；忽略 answer/final_answer）
        │
        ▼
万物场论 WanwuFieldModel（24 粒子空间粒子场 + 16 法则 + 硬约束审计）
        │
        ▼
羽佳学交互 YujiaInteraction（观察者-环境统一、用户轮廓、共鸣评分、checklist 适配）
        │
        ▼
行动：满血基线 A 永远先跑
  ├─ route∈{code_sandbox, search} 且有 candidate_fn → 只起一类候选
  ├─ 外部裁判 judge_fn 裁决（external=True 才算）
  ├─ accepted：候选替换基线，且 external+有 principle → 写 active 种子
  └─ 不 accepted：rollback=True，回满血基线 A，不写新种子；已召回种子 credit(win=False)
        │
        ▼
空殿常佳（反思/修性/觉悟压缩）+ 观自在扫描 + 24 tick 脑节律 BrainRhythm
        │
        ▼
三层治理：宪法层只读（locked）；策略层只提案→人类审批→合入/回滚；记忆层可写元数据
        │
        ▼
同一 trace 落盘（five_in_one: hetu / wanyi / weishi / yujia / evolution_wukong）
```

“一体”判据：同一 `data_dir`、同一 `SelfState`、同一 `SeedStore`、同一 `TaskState`、同一 trace、同一外部裁判、同一回滚责任；不是五个独立脚本各写各的日志。

## 2. 模块与文件

| 文件 | 职责 |
|---|---|
| `xiaoyuan_brain/hetu_luoshu.py` | 河图洛书九宫八卦 384 爻位**工程门控辞**（非《周易》古经原文，不做术数预测）；`HetuYaoGate` 生成 384 行确定性分类表 |
| `xiaoyuan_brain/wanwu_field.py` | 空间粒子场（24 粒子）、16 条万物场论法则、守恒/熵/相干度、决策硬约束审计 |
| `xiaoyuan_brain/weishi.py` | 末那识 `SelfState` + 阿赖耶识 `SeedStore` + `TaskState` + 前五识 `SenseIntake` |
| `xiaoyuan_brain/yujia.py` | 羽佳学交互：用户轮廓、共鸣评分、checklist 适配 |
| `xiaoyuan_brain/governance.py` | 三层治理（宪法/策略/记忆）+ 提案审批回滚 + 审计日志 |
| `xiaoyuan_brain/evolution.py` | 观世音 / 观自在 / 空殿常佳（reflect/shuxing/juewu）/ 24h 节律 `BrainRhythm` |
| `xiaoyuan_brain/sevenb_kernel.py` | 真实 7B 4bit NF4 惰性加载与推理（`RealSevenBInvoker`） |
| `xiaoyuan_brain/local_brain.py` | `RuleKernel`、`SevenBKernel`、`validate_decision`、`LocalBrainRuntime` |
| `tests/test_local_brain.py` | 9 项功能单测（pytest） |
| `experiments/run_real_eval.py` | 真实 7B 行为级实测脚本（单进程单模型） |
| `experiments/out/real_eval_20261222_151841.json` | 真实实测原始记录 |
| `models/physics_adapter_v2/` | 旧物理法则 adapter 副本（仅留档；本轮真实路由实验**未加载**） |

## 3. 实测摘要（真实 7B，2026-12-22）

- 环境：RTX 4070 Laptop 8GB；模型 `D:\AI模型\DeepSeek-R1-Distill-Qwen-7B`（base，4bit NF4，不加旧物理 adapter）；加载 40.99s；28 次真实调用，平均 3.317s/次，GPU 峰值 5490.4MB。
- 功能单测：`9 passed`。
- 路由探针 8 题：JSON 合法 8/8（100%），路由命中 4/8（50%）；错例多为过度选 `search`（r2 code→no_tool；r6/r7 问答→search；r8 直答→search）。
- 种子注入翻转 4 题 × 2：翻转 1/4（25%，sf4 `no_tool→search`）；种子已进下一轮提示，但 7B 不必然改变动作。
- 失败归因 4 题：JSON 合法 4/4，命中 4/4。
- 端到端受控回路（正例 3 题）：e1 `code_sandbox` 外部接受 → 写 `seed_1` active；e2/e3 同族自动召回 `seed_1` → 外部接受；seed_store 最终 `n=1, active=1, uses=2, wins=2, losses=0, external=True`。
- 负例（真实 7B 与规则对照）：候选差 → `rollback=True`、`final_source=base`、`seeds_written=[]`。
- 24 tick 压缩节律：规则版 0.406s 完成 24 ticks，24 条心跳，0 错误；真实 24h 常驻 **NOT_RUN**。
- 官方 EdgeBench 开卷真题 × 本地小脑：**NOT_RUN**（本轮为本地机制实测，不是官方分数/提分结论；前轮 3.7 官方 7 题三轮均不显著）。

## 4. 复现

```powershell
Set-Location "D:\小袁asi本地小脑系统工程"
& C:\Users\a\AppData\Local\Programs\Python\Python312\python.exe -B -m pytest tests -q
$env:CUDA_VISIBLE_DEVICES="0"; $env:PYTHONUNBUFFERED="1"
& C:\Users\a\AppData\Local\Programs\Python\Python312\python.exe -B -X utf8 experiments\run_real_eval.py
```

## 5. 红线

- 宪法层只读；策略层禁止运行时直改，只能提案→人类审批→合入/回滚。
- 记忆层可运行时写元数据/种子，但种子只存原则不存答案/代码；`external=True` 且 `evidence_ok=True` 才 active；本地自评/生成不作为准入。
- 7B 建议非法 JSON/越界字段 → `RuleKernel` 兜底；`answer`/`final_answer` 字段被忽略；7B 不改宪法/不直接拒答/不写隐藏答案。
- 满血基线 A 永远先跑；无外部裁判确认不替换答案；负例回滚且不写新种子。
- 24h 节律当前只跑了压缩 24 tick；真实 24h 常驻与真实联网前五识采集未跑。

## 6. 下一步目标（LB-1.1，2026-12-22）

按 `小袁ASI本地小脑系统工程_落实与真实7B实测报告_20261222.md` 的实测（route 4/8=50%、seed 翻转 1/4=25%、端到端候选/裁判脚本化），下一步先做 **7B gate 本地蒸馏**：

- 文档：`D:\XiaoyuanASI_System\小袁ASI本地小脑系统工程_下一步目标_五位一体7B融合与本地蒸馏_豆包落实白皮书_20261222.md`（DOCX 同名，`D:\小袁白皮书\01_架构总纲\`）；
- 目标：留出 route ≥80%、`call_tool` 100% 一致、seed 翻转 ≥60%、四类归因 ≥80%、1–2 个真实任务闭环；
- 顺序：更新1 冻结 1.0/修 call_tool 派生 → 更新2 gate 数据 → 更新3 gate QLoRA（base 7B，不加载旧 physics adapter）→ 更新4 留出评测 → 更新5 接真实 7B shadow + 真实闭环 → 更新6 seed SFT/DPO → 更新7 24h/1221/官方（LB-2.0）；
- 只蒸 route/归因/工具选择/种子条件，不蒸答案；未过门保持 RuleKernel/base，不宣称提分/智能/自主意识/ASI。

## 7. LB-1.2 后：小脑+外挂在线底座 100 题真题实测（2026-12-22）

- 报告：`小袁ASI本地小脑+外挂底座_OpenBookQA_100题实测报告_20261222.md`
- OpenBookQA 官方 test 固定抽样第 1 轮 100 题；本地 7B + integrated_adapter_v2 **69/100**、外挂 `deepseek-v4-pro` **97/100**、`cloud_for_direct` 小脑调度外脑 **97/100**（100/100 走外脑）、`escalate_low_conf` **69/100**（0/100 走外脑；小脑 100 题 `confidence=0.92、hedge=false、route=no_tool`）。
- 结论：**跑通；但 97/100 全部来自外挂强底座，小脑本轮没有答案增益；小脑不知道何时叫外脑**。实时 web 搜索 NOT_RUN（无 Brave/Serper key）；官方 12h/134 题/第三方 NOT_RUN；不宣称提分/智能/自主意识/ASI。
