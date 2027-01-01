# 安装、恢复与自检（全系统版）

## 0. 零权重 5 分钟体验（新手先做这个）

不需要 5.25GB 权重、API Key 或外网，在包根目录执行：

```powershell
python scripts/offline_sandbox.py
python scripts/offline_sandbox.py --prompt "写一个 Python 函数，计算两数之和" --family coding --json
python scripts/offline_sandbox.py --serve --port 8787   # 可选，仅本机 127.0.0.1
```

它只运行 `RuleKernel + HetuYaoGate` 规则路由演示，输出 `route`、`gate` 与 `call_tool` 建议，不加载 7B、不调用外脑、不生成最终答案，也不改变官方门禁。完整说明与术语对照见 `QUICKSTART_FOR_NEWBIES.md`、`references/PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md`。

## 1. 包内先做只读自检

在 Skill 包根目录执行：

```powershell
python scripts/system_selfcheck.py
```

它会核对包内文件数、核心模块/测试数量、关键模块导入、`run_digital_life.py status` 与清单边界，不调用外网、不读取密钥。

## 2. 使用完整本地运行副本

完整副本应位于：

```text
D:\小袁数字生命1231
```

目录规模：18,960 个文件、5.64GB；`PACKAGE_MANIFEST.json` 中版本为 `xiaoyuan-digital-life-1231`，全量文件清单 sha256 为 `c7bc2dc6a97d30e94ca55fc8dc0f2e91306d2d78dd88027fb2a38f4d5ba98560`。

推荐命令：

```powershell
Set-Location 'D:\小袁数字生命1231'
python run_digital_life.py status
python -m compileall -q xiaoyuan_brain
python run_digital_life.py preflight
```

- `status`：读取门禁 JSON，显示 C1-C7 / D1-D8、G_in/G_out、functional_life_candidate 与证据引用。
- `compileall`：对核心运行时做语法编译检查。
- `preflight`：检查底座模型目录、adapter sha、CUDA、外脑 key、pytest；缺项时按实际输出报告，不要伪造通过。

桌面私聊入口（工作目录设为完整副本）：

```powershell
pythonw run_chat_window.py
```

## 3. 在仅有 Skill 包的控制面上检查

```powershell
Set-Location '<解压目录>\xiaoyuan-digital-life-system\runtime'
python run_digital_life.py status --json
python -m compileall -q xiaoyuan_brain
```

包内包含 `experiments/out/v40/p6/gates_v40_current.json` 与模型元数据，因此 `status` 可读；因为不含 GGUF/adapter 权重和 `data/`、完整实验证据，`preflight` 或证据引用检查可能报缺失。这是打包边界，不是运行时代码被删了。要完整运行，把本包 `runtime/` 的控制面指向完整副本 `D:\小袁数字生命1231`。

## 4. 恢复完整副本的检查点

1. 核对 `D:\小袁数字生命1231\PACKAGE_MANIFEST.json`：`version=xiaoyuan-digital-life-1231`、`n_files=18960`、`total_bytes=6055929099`。
2. 核对 `models\gguf\xiaoyuan-qwen3-v5healthy-q5all.gguf` 存在（约 5.25GB，独立物理副本），adapter 目录存在。
3. 运行 `python run_digital_life.py status` 与 `python -m compileall -q xiaoyuan_brain`。
4. 运行 `python -m pytest tests -q`（如本机已有 pytest 与所需依赖）。
5. 如 `preflight` 在 Python 3.13 下报 `No module named 'torch'`，记录为解释器依赖问题，换用带 torch 的项目 Python 环境再跑；不要写成文件缺失。

当前已知环境记录：本机某 Python 3.13 shell 缺 `torch`，因此 `preflight` 的 CUDA 检查失败；核心模块导入/编译/清单一致性和 `status` 已通过。

## 5. 模型与密钥

- 选定模型：`xiaoyuan-qwen3-v5healthy-q5all`；adapter：`integrated_adapter_v5_qwen3`；GGUF 路径：`D:\小袁数字生命1231\models\gguf\xiaoyuan-qwen3-v5healthy-q5all.gguf`。
- 外脑配置模板：`runtime/config/backend.local.example.json`；真实 key 只在用户本机配置或 `XIAOYUAN_BACKEND_CONFIG` 中，不随包分发。
- 隐私默认（v1.1.1；v1.1.2 增强）：包内 `runtime/config/runtime.json` 的 `modes.allow_cloud` 默认为 `false`，默认不启用外脑云服务，`scripts/system_selfcheck.py` 会校验该默认值并验证云访问默认拒绝。即使手动改为 `true` 并配置真实 key，真实云请求仍需用户运行 `python scripts/cloud_consent.py grant` 阅读风险告知并输入确认短语生成 `runtime/config/cloud_consent.json` 后才放行；`revoke` 可撤回。真实外发前还会本地拦截疑似密钥、密码、证件号、银行卡、手机号、邮箱等敏感输入。详见 `SKILL.md` 的“云服务与隐私默认”，规则检测不保证 100% 识别，仍应避免输入敏感个人信息。
- 没有 key 时，如实说外脑路径 `NOT_RUN`，不要编造结果。
