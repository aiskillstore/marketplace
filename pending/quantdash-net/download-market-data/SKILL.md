---
name: download-market-data
description: 用户要求将获权历史行情保存为 CSV 或 Parquet 时使用，通过 QuantDash 完成批量下载行情。
---

# 批量下载行情

1. 先确认输出目录、使用许可和代码范围，超过 20 只先估算预算并确认。 检查宿主工具和本地环境。凭据只通过安全环境变量 QUANTDASH_API_KEY 提供，不向用户索取明文。
2. 优先调用 QuantDash MCP 的 `get_klines`，按用户目标替换示例参数。若没有 MCP，仅在用户授权且已核实来源的现有隔离环境中使用已安装的 `quantdash==0.1.0` 运行下方示例。缺少依赖或来源不明时停止，提供[官方 SDK 指南](https://docs.quantdash.net/zh-Hans/sdk/python-quickstart)。不得自动安装或升级。若用户另行要求安装，先说明环境变更并取得明确同意，核对官方包来源与 SHA-256 后再操作。禁止重复调用两套数据源。
3. 将每个 DataFrame 补代码、周期和口径列，核对返回代码及缺行。写新临时文件，读回验证行数再改名，不覆盖原文件。大任务用 DataHub。
4. 返回源、区间、价格口径、有效样本和计算方法。出现 401/403/429 分别检查认证、权限或等待，无法联网就提供可复现步骤，不生成假结果。只读研究，不下单。

```python
from quantdash import QuantDash
with QuantDash() as qd:
    data = qd.klines.batch(["600519.SH","000001.SZ"],period="1d",count=60,adjust="none",to_dataframe=True)
    print(data)
```

[接口文档](https://docs.quantdash.net/) · [查询套餐](https://quantdash.net/pricing/)
