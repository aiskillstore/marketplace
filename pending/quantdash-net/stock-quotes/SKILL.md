---
name: stock-quotes
description: 查询自选股最新报价、昨收或涨跌时使用，通过 QuantDash 完成查询股票快照。
---

# 查询股票快照

1. 确认交易所后缀，最多 5 只先查。 检查宿主工具和本地环境。凭据只通过安全环境变量 QUANTDASH_API_KEY 提供，不向用户索取明文。
2. 优先调用 QuantDash MCP 的 `get_quotes`，按用户目标替换示例参数。若没有 MCP，在可信 Python 环境安装 quantdash==0.1.0 后可以使用下面的读取示例。禁止重复调用两套数据源。
3. 列出快照时间、昨收、最新价及变化率。闭市时报最后报价，不称当前成交。
4. 返回源、区间、价格口径、有效样本和计算方法。出现 401/403/429 分别检查认证、权限或等待，无法联网就提供可复现步骤，不生成假结果。只读研究，不下单。

```python
from quantdash import QuantDash
with QuantDash() as qd:
    data = qd.quotes.get(symbols=["600519.SH"], to_dataframe=True)
    print(data)
```

[接口文档](https://docs.quantdash.net/) · [查询套餐](https://quantdash.net/pricing/)
