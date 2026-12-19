---
name: akshare-migration
description: 迁移旧版股票行情调用或判断兼容范围时使用，通过 QuantDash 完成迁移 AKShare 脚本。
---

# 迁移 AKShare 脚本

1. 先确认范围。仅静态扫描时，在用户指定的项目目录用已安装的 `quantdash-migrate scan .`，不执行项目代码。工具缺失时给出[安装说明](https://github.com/quantdash-net/quantdash-akshare-adapter)。返回文件、行号、调用、候选映射和待核对项，注明动态调用可能漏检，到此结束。无需 Key，不请求行情，不修改文件。
2. 用户明确要求验证行情时，检查宿主工具和本地环境。凭据只通过安全环境变量 QUANTDASH_API_KEY 提供，不向用户索取明文。
3. 优先调用 QuantDash MCP 的 `get_klines`，按用户目标替换示例参数。若没有 MCP，仅在用户授权且已核实来源的现有隔离环境中使用已安装的 `quantdash==0.1.0` 运行下方示例。缺少依赖或来源不明时停止，提供[官方 SDK 指南](https://docs.quantdash.net/zh-Hans/sdk/python-quickstart)。不得自动安装或升级。若用户另行要求安装，先说明环境变更并取得明确同意，核对官方包来源与 SHA-256 后再操作。禁止重复调用两套数据源。
4. 保留旧环境，用同一区间对齐日期与 OHLC；成交量单位、复权或列不符时阻止切换，列回滚入口。
5. 返回源、区间、价格口径、有效样本和计算方法。出现 401/403/429 分别检查认证、权限或等待，无法联网就提供可复现步骤，不生成假结果。只读研究，不下单。

```python
from quantdash import QuantDash
with QuantDash() as qd:
    data = qd.klines.get("600519.SH",period="1d",count=30,adjust="none",to_dataframe=True)
    print(data)
```

[接口文档](https://docs.quantdash.net/) · [查询套餐](https://quantdash.net/pricing/)
