# 小袁AGI 小袁数字生命系统（全系统版）

[![Listed in ToolIndex](https://toolindex.org/badges/toolindex.svg)](https://toolindex.org/)

**完整系统公开源码仓库 · v1.1.2**  
小袁AGI 数字生命系统的可移植控制面与工程快照，不是单点提示词、话术或轻量技能外壳。

- 运行快照：`xiaoyuan-digital-life-1231`
- 能力证据：`v7.56`（2026-12-31）
- 包内实装：61 个 Python 运行时模块、统一入口 `runtime/run_digital_life.py`、88 项测试、配置模板、模型元数据、门禁 JSON 与能力报告
- 不含：本地 GGUF/adapter 权重（约 5.25GB）、私有聊天状态、用户数据、API key
- 包结构：见 [`SKILL.md`](SKILL.md)、[`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md)、[`INSTALL_AND_VERIFY.md`](INSTALL_AND_VERIFY.md)

## 快速开始

首次使用先读 [`QUICKSTART_FOR_NEWBIES.md`](QUICKSTART_FOR_NEWBIES.md)。零权重、零 API Key 的离线规则沙盒示例：

```powershell
python scripts/offline_sandbox.py
python scripts/offline_sandbox.py --prompt "写一个 Python 函数，计算两数之和" --family coding
python scripts/offline_sandbox.py --serve --port 8787   # 仅绑定 127.0.0.1
python scripts/system_selfcheck.py
```

离线沙盒只运行 `RuleKernel + HetuYaoGate`，演示 route/gate/call_tool 建议；不加载 7B 权重、不调用外网、不生成最终答案，也不改变官方门禁。

## 能力与边界

- 官方门禁仍为 `official 0/7`、`G_in=false`、`G_out=false`、`functional_life_candidate=false`。
- v7.56 外脑公开自测 95.00% 为非官方、非纯本地成绩，不等同于官方达标、数字生命或 ASI。
- `《货币场方程》F=v/ρ` 只是行动诊断隐喻，不是物理定律或收益预测；不承诺录用、暴富或改命。
- 云访问默认关闭；真实云请求需要 `allow_cloud=true` 且通过交互式同意双闸门。敏感输入在本地检测并拦截，规则检测不保证 100% 识别。
- 网站/平台上的公开下载、试用、平台扫描或 Live 状态，不等同于官方认证、人工审核通过或安全 clean。

## 获取与付费版本

- 本仓库是 MIT 许可的公开可移植控制面源码，可按 LICENSE 使用、修改与再分发。
- 在线货架采用“限额免费 + 长期付费”模式；付费托管与兼容交付不改变上述能力边界，也不代表官方门禁通过。
- 公开货架：<https://skillpay.alipay.com/public/xiaoyuan-digital-life>

## 作者与许可

作者：丛云天（Yuntian Cong），独立研究者，ORCID <https://orcid.org/0009-0007-8507-0890>。  
许可：MIT，见 [`LICENSE`](LICENSE)。
