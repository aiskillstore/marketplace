# 订单报价差异核对 / Order Quote Diff

逐项核对已批准报价和客户订单字段；变更与缺失交人工确认，不自动接单。

Compare selected structured fields in an approved quote and incoming order; flag changes and unknowns without accepting the order.

Python 3.10+ standard library. Run `python scripts/compare.py examples/case-1.json`. Public preview release v0.1.0; deterministic local CLI with synthetic fixtures. See LICENSE for usage terms.
