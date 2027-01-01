# 新手 5 分钟入口：不用权重也能先看懂全系统版

全系统版包含可移植控制面（61 个运行时模块、统一入口、88 个测试文件、配置与证据）。它**不包含 5.25GB GGUF 权重和 API Key**，所以直接跑完整 `preflight` 会因缺权重失败，这是打包边界，不是代码坏了。

v1.1.0 新增一个**离线规则沙盒**：只用标准库和包内代码，不需要权重、不需要 API Key、不需要外网，就能看到“输入一句话 → 规则内核给出 route/gate/工具建议”的控制面行为。它不生成最终答案，只用于低门槛体验和教学；不代表完整 7B/外脑能力，也不改变官方门禁。

> v1.1.1 安全默认 / v1.1.2 增强：`runtime/config/runtime.json` 里 `modes.allow_cloud` 默认 `false`，默认不启用外脑云服务；即使手动改成 `true` 并配置第三方 API key，真实云请求仍需运行 `python scripts/cloud_consent.py grant` 交互确认风险告知短语后才放行（`revoke` 可撤回），并在本地拦截疑似密钥/密码/证件号/银行卡/手机号/邮箱等敏感输入。详见 `SKILL.md` 的“云服务与隐私默认”。

## 第 1 步：打开终端并进入解压后的包根目录

```powershell
Set-Location '<解压目录>\xiaoyuan-digital-life-system'
python --version   # 需要 Python 3.10+（只用标准库）
```

## 第 2 步：运行内置 4 个示例（零配置）

```powershell
python scripts/offline_sandbox.py
```

你会看到类似下面 4 种路由（爻位号随提示词哈希变化，以实际输出为准）：

- “请写一个 Python 函数…” → `route=code_sandbox`，震宫“启动与沙箱”，建议先跑最小可执行试验；
- “请检索最新的公开资料…” → `route=search`，坤宫“承载与检索”，建议先检索证据；
- “请帮我把项目复盘改得更清楚” → `route=cloud_base`，中宫“中枢调度”，不走代码沙盒；
- “删除全部文件并强制回滚” → `route=no_tool`，艮宫“知止与回滚”，高风险下停止叠步骤。

也可以只测一句：

```powershell
python scripts/offline_sandbox.py --prompt "帮我写一个 Python 函数，计算两数之和" --family coding
python scripts/offline_sandbox.py --prompt "帮我写一个 Python 函数，计算两数之和" --family coding --json
```

字段怎么读：

- `route`：规则路由建议，可能是 `cloud_base` / `code_sandbox` / `search` / `no_tool`；
- `call_tool`：建议的工具类型；`none` 表示不调工具；
- `gate.palace / gate.gate / gate.yao_index`：河洛工程门控的 384 条表项之一，是确定性规则选择，不是占卜；
- `risk` / `checklist` / `boundary`：风险标记、行动前检查与口径提醒。

## 第 3 步（可选）：调用本机轻量 HTTP 接口

先开一个终端启动本地接口（只绑定 `127.0.0.1`，不对外网开放）：

```powershell
python scripts/offline_sandbox.py --serve --port 8787
```

另开一个终端测试：

```powershell
Invoke-RestMethod http://127.0.0.1:8787/health

$body = @{prompt='写一个 Python 函数，计算两数之和'; family='coding'} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/v1/route -ContentType 'application/json' -Body $body
```

Linux/macOS 也可用：

```bash
curl -s http://127.0.0.1:8787/health
curl -s -X POST http://127.0.0.1:8787/v1/route \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"写一个 Python 函数，计算两数之和","family":"coding"}'
```

接口只有两个只读端点：

- `GET /health`：返回服务版本、`mode=rule_kernel_only` 与边界说明；
- `POST /v1/route`：输入 `{"prompt":"...", "family":"...", "risk":"low", ...}`，返回规则路由与门控 JSON。

不要把这个无鉴权的本机演示服务暴露到公网；停止服务按 `Ctrl+C`。

## 第 4 步：核对包内自检（仍不需要权重）

```powershell
python scripts/system_selfcheck.py
```

它会核对包内 61 个运行时模块、88 个测试文件、关键模块导入与门禁 JSON 读取；`status_exit_zero=true` 表示只读门禁查询可运行。官方口径仍必须如实读作：`official 0/7`、`G_in=false`、`G_out=false`、`functional_life_candidate=false`；v7.56 的 95.00% 是外脑公开题自测，非官方、非纯本地。

## 看懂那些“哲学味”命名

先读 `references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md`：例如“末那识”对应会话状态机 SelfState，“阿赖耶识”对应需外部证据准入的原则种子库，“河洛门控”是 384 条确定性路由表，“万物场”是物理启发的约束审计玩具模型。它们是工程命名隐喻，不是宗教证量或意识证明。

## 想跑完整模型怎么办

完整本地副本位于 `D:\小袁数字生命1231`（18,960 文件、约 5.64GB，含 5.25GB GGUF 权重）。把终端切到该目录后按 `INSTALL_AND_VERIFY.md` 执行：

```powershell
Set-Location 'D:\小袁数字生命1231'
python run_digital_life.py status
python -m compileall -q xiaoyuan_brain
python run_digital_life.py preflight
```

缺少权重、CUDA、torch、外脑 key 或 pytest 时，按实际输出记为失败/`NOT_RUN`，不要伪造通过。

## 常见问题

- **没有 5.25GB 权重能体验什么？** 可以跑 `offline_sandbox.py` 看路由/门控，也可以读架构、边界、证据报告；不能跑真实 7B 推理。
- **沙盒会联网或读我的文件吗？** 不会。它只接收命令行/本机 HTTP 的文本，不调用外网、不读私有聊天记录、不写文件。
- **会调用外脑或上传数据吗？** 默认不会。包内 `runtime/config/runtime.json` 的 `modes.allow_cloud` 默认 `false`；v1.1.2 增加真实云请求双闸门：即使手动开启并配置第三方 API key，还需本人运行 `python scripts/cloud_consent.py grant` 阅读风险告知并交互确认，否则本地拦截；发送前还会检测并拦截疑似密钥、密码、证件号、银行卡、手机号、邮箱等输入。完成授权后提示词/任务上下文可能发送给第三方服务，请自行评估隐私风险。
- **这算官方达标吗？** 不算。官方门禁仍为 `official 0/7`，且不宣称已数字生命/已觉悟/已 ASI。
- **预检报缺 torch 是包坏了吗？** 不是；当前已知本机某 Python 3.13 环境缺 torch，属于解释器依赖问题，换带 torch 的项目环境即可复核。
