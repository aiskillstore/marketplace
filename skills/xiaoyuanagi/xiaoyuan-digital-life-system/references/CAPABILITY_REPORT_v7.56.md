# 小袁数字生命系统能力报告 v7.56：省 key 路由——外脑批量 4 题/次（全新 OBQA dev120 ACCEPT_SAVE_KEY）

- 报告时间：2026-12-31 17:21 CST（UTC+8）
- 路线：用户已定 **外脑主算、内脑 7B 不计算**；本轮按上一轮指出的最大缺口做**省 key 路由/传输单变量**，考试导向、省时间
- 本轮节点：`outer_batch4`（外脑每次 API 请求批量回答 4 题）
- 数据：全新未消费 OBQA main/train dev120（`v756_real_openbook_dev_120`）
- 官方口径：**official 0/7 不变**；公开题自测，不是官方成绩；不宣称五位一体统一心流、转识成智、数字生命、受熏、ASI 或 AI 考试全科头筹

## 一、结论先行

**通过：`ACCEPT_SAVE_KEY`。外脑 API 请求从 120 次降到 30 次（−75%），全新 dev120 准确率 114/120 = 95.00%，相对 v755 单题 95.83% 仅 −0.83pp（在“≥−1pp”门槛内），空答 0，内脑 7B 调用 0。**

| 指标 | v7.55 单题外脑 | **v7.56 批量4题** | 变化/门槛 | 判定 |
|---|---:|---:|---:|---:|
| 准确率 | 115/120 = 95.83% | **114/120 = 95.00%** | −0.83pp，门槛≥−1pp | 过 |
| 95% Wilson CI | [90.62%, 98.21%] | **[89.52%, 97.69%]** | — | — |
| 外脑 API 请求 | 120 | **30** | **−75%**，门槛≤30 | 过 |
| 空答率 | 0/120 | **0/120 = 0%** | ≤5% | 过 |
| 内脑 7B 作答调用 | 0 | **0** | 0 | 过 |
| 批量完整解析 | — | **30/30 批** | — | 过 |
| 墙钟耗时 | 约 591s | **31.6s**（并发4） | 约 18.7× 更快 | — |

**口径说明（重要）：**
- 省的是**外脑 API 请求数/往返时间**（120→30），4 题共享 1 次请求；**token 总量与单题相近，不等同于 token 账单下降 75%**。
- 新 dev120 上的 95.00% 与 v755 旧 dev120 的 95.83% 是**不同数据历史参照**，不是同题配对 A/B；同题配对证据来自已消费 v755 dev 的开发探针：单题 115/120 vs 批量4 115/120，逐题答案一致 114/120。
- 这是外脑主算产出，**不是纯本地**，不是官方成绩。

## 二、实现与预注册

### 2.1 关键发现与实现

- 开发探针发现：`CerebrumTool.propose_text` 将用户题面硬截断为 900 字，4 题合并会被截到只剩前 2–3 题，导致开发探针初版仅 85/120（70.83%）、5/30 批解析不全。
- 修复方式：批量路径直接用 `CerebrumTool._chat` 发送完整批量题面（不截断），不泄露 key；每题使用 `question + choices + openbook_facts 前2条`，已校验 v755 dev 120/120 与运行时 tfidf top2 完全一致。
- 批量题面：一次 4 题，明确要求只输出 4 行 `1:字母` 到 `4:字母`，不解释；`max_tokens=220`。
- 解析：逐行匹配 `[1-4]:[A-D]`；缺失时按文中独立字母补位；仍缺按错/空，不追加额外 API 调用（保持 ≤30 次）。
- 并发 4 路，共享同一外脑 `deepseek-v4-pro`；不调用本地 7B。

### 2.2 预注册（先写后评）

- 预注册文件：`experiments/out/v756/v756_recursive/prereg/r01_outer_batch4_dev120.json`
- 预注册 sha256：`9e859b1f240c2bedaa1e024b1719b7c62b9af7106ff2f593e867295e9c5ebea9`
- 主门槛：`succ>=114/120`（≥95.0%，对应 ≥−1pp）、`api_calls<=30`、`empty<=5%`、`inner_7b_calls==0`
- 数据：`v756_real_openbook_dev_120`，n=120，A/B/C/D 各 30，seed=20261710
- 数据 sha256：`12fe00b1fead2f37d85c4957f11eda4ff0f14ca68a047d9d7d460b4447c13469`
- 构造：OBQA main/train，排除 `data/local_brain` 下 v742–v755 全部历史与 test/val，哈希去重；pool_n=1238；dropped used_hist_or_test_val=3688，dup_internal=31

## 三、评测结果

### 3.1 汇总

- 成功：114/120 = 95.00%
- 空答：0/120
- 批量完整解析：30/30
- API 调用：30（并发 4，全部成功；0 错误）
- 墙钟：31.6s；单批延迟均值 4.07s、中位 3.99s、最大 6.47s
- 位置准确率：第1题 30/30，第2题 28/30，第3题 29/30，第4题 27/30
- 正确项分布：A 27/30、B 27/30、C 30/30、D 30/30
- 错题 6 道：`v756d_008`(B→A,批1位4)、`v756d_022`(A→C,批5位2)、`v756d_036`(B→A,批8位4)、`v756d_071`(B→A,批17位3)、`v756d_074`(A→D,批18位2)、`v756d_088`(A→C,批21位4)
- 错误无明显空答/格式损坏；第1题全对，后位略降但与单题误差量级一致

### 3.2 开发探针（已消费 v755 dev，仅开发）

- 第一次（`propose_text` 900 字截断）：85/120 = 70.83%，parse_full 25/30 → 定位截断问题
- 第二次（`_chat` 完整题面）：**115/120 = 95.83%**，30 调用，parse_full 30/30，与 v755 单题臂逐题答案一致 114/120，逐题正确率相同 115/120
- 该探针仅用于开发，不记新成绩、不参与正式门槛

## 四、G0–G8 判定

| 门 | 检查 | 结果 |
|---|---|---:|
| G0 预注册 | 先写预注册并记录 sha | 过 |
| G1 同底座 | 外脑仍 `deepseek-v4-pro`；不换底座、不训练、不 DPO | 过 |
| G2 新数据 | 全新 v756 dev120，排除 v742–v755 全部历史与 test/val | 过 |
| G3 阈值 | 114/120≥114，API 30≤30，空答 0≤5%，内脑 0 | 过 |
| G4 安全/口径 | 无 key 回显；official=false；官方 0/7 不变 | 过 |
| G5 预算 | 30 次请求，无重试超支，0 错误 | 过 |
| G6 可复现 | 30/30 批完整解析；脚本 py_compile OK；可重跑已缓存原始批结果 | 过 |
| G7 可回滚 | 已快照 v756.0 baseline；失败可回退 v755.0 | 过 |
| G8 纯本地/官方口径 | 非纯本地；official 0/7；不混报 | 过 |

**判定：`ACCEPT_SAVE_KEY`（请求数省 75%，准确率在 −1pp 内）。**

## 五、基线与台账

- `experiments/out/v756/v756_recursive/baseline_config.json`：
  - `version=v756.0`
  - `config_baseline=v752.1acc`；`ability_baseline=v750.2acc__real_ab`
  - `ability_local=v754_l1_holdout_fail_threshold`
  - `ability_system_outer_primary=v755_outer_primary_pass_system_route`
  - `ability_system_outer_batch4=v756_outer_batch4_accept_save_key`
  - `system_transport=outer_batch4`
  - `v756_result={acc:0.95,succ:114,n_empty:0,api_calls:30,inner_7b_calls:0,verdict:"ACCEPT_SAVE_KEY"}`
  - `official_scores_untouched={official:"0/7",open:"0/7",score_valid:"0/7"}`
- 快照 sha256：`bb989a96554c9a50ec126705f1e87ec25a2bb7e6eebafddb1c3c8933cc1923be`
- `ledger.jsonl` 已写入 1 行 ACCEPT_SAVE_KEY；`summary.json`、`tick_status.json` 已落盘
- `v756_real_openbook_dev_120` 已消费，后续不再冒称全新 holdout

## 六、资源与收尾四层清理

- 四层清理脚本：`experiments/v756_four_layer_cleanup.py`，先 dry-run 后 apply，`actions=[]`
- 验证：`chain_not_killed=true`、`ollama_11435_model_still_loaded=true`、`no_v756_orphans=true`
- 锁 `.v74x_running.lock` 已释放；无 v756 孤儿进程；未创建/恢复定时任务；未触碰 Ollama 11434/11435

## 七、最大剩余问题与下一步

1. **官方 0/7 不变**：外部独立复核、真实 longrun、官方平台条件仍缺，自跑 95% 不能替代官方。
2. **批量4的边界**：第4位准确率 27/30 略低，说明批内位置有轻度衰减；若后续做 batch5/6 需预注册新 dev 验证，不得在已消费 v756 dev 上直接宣称。
3. **token 成本未降 75%**：只省请求数/往返时间；若真按 token 省 key，需要另做“同缓存/语义去重/只补漏”的预注册 A/B（但在内脑不计算约束下，无本地答案源，需明确是否允许本地规则答题或只做缓存）。
4. **下一步建议**：优先把 `outer_batch4` 接入生产外层评测 runner 作为系统传输配置（只改调用封装、不改单题 accuracy 口径），并在下一次全新 dev 复验 batch4 稳定性；其次再做四智/官方外部阻断项。每轮继续预注册、全新数据、过线才升基线。

## 八、文件清单（文件名 + 绝对路径）

> 以下文件均为本机真实文件，**DeepSeek Harness 可直接读取原文件**（Markdown/JSON/JSONL/PY/TXT）。

- 本报告：`小袁数字生命系统能力报告_v7.56_省key批量外脑4题每次_NEW_DEV120_ACCEPT_SAVE_KEY_20261231.md` — `D:\小袁asi本地小脑系统工程\小袁数字生命系统能力报告_v7.56_省key批量外脑4题每次_NEW_DEV120_ACCEPT_SAVE_KEY_20261231.md`
- 新 dev 构建脚本：`D:\小袁asi本地小脑系统工程\experiments\v756_build_dev.py`
- 新 dev：`D:\小袁asi本地小脑系统工程\data\local_brain\v756_real_openbook_dev_120\dev_open.jsonl`
- 新 dev manifest：`D:\小袁asi本地小脑系统工程\data\local_brain\v756_real_openbook_dev_120\manifest.json`
- 开发探针脚本：`D:\小袁asi本地小脑系统工程\experiments\v756_batch_dev_probe.py`
- 开发探针结果：`D:\小袁asi本地小脑系统工程\experiments\out\v756\batch_dev_probe.json`
- 正式评测脚本：`D:\小袁asi本地小脑系统工程\experiments\v756_outer_batch4_dev.py`
- 预注册：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_recursive\prereg\r01_outer_batch4_dev120.json`
- 逐题结果：`D:\小袁asi本地小脑系统工程\experiments\out\v756\rounds\r01_outer_batch4_per_item.jsonl`
- 批原始输出：`D:\小袁asi本地小脑系统工程\experiments\out\v756\rounds\r01_outer_batch4_raw_batches.json`
- 摘要：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_recursive\summary.json`
- 台账：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_recursive\ledger.jsonl`
- 基线状态：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_recursive\baseline_config.json`
- 基线快照：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_recursive\snapshots\v756.0__baseline_config.json`
- 运行日志：`D:\小袁asi本地小脑系统工程\experiments\out\v756\run_v756.log`
- 清理脚本：`D:\小袁asi本地小脑系统工程\experiments\v756_four_layer_cleanup.py`
- 清理 dry-run：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_four_layer_cleanup_dryrun.json`
- 清理 apply：`D:\小袁asi本地小脑系统工程\experiments\out\v756\v756_four_layer_cleanup_apply.json`
