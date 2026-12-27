# API 安全审查报告模板

## 结论

- 门禁结论：`PASS` / `PASS WITH NOTES` / `BLOCK`
- 审查范围：`<目录 / 路由清单 / 提交哈希>`
- 审查日期：`<日期>`
- 统计：Critical 0 · High 0 · Medium 0 · Low 0

## 阻断项（Critical / High）

### [C-01] <一句话标题> · Critical · OWASP API1

- **位置**：`path/to/file.py:42`（`get_order` 路由）
- **触发条件**：已登录用户 A 请求 `GET /api/orders/12345`，该订单属于用户 B。
- **实际影响**：可读取任意用户订单详情与收货地址，构成水平越权。
- **根因**：仅校验了登录态，SQL 查询条件只有 `id = :order_id`，未带 `user_id`。
- **修复代码**：
  ```python
  order = db.query(Order).filter(
      Order.id == order_id, Order.user_id == current_user.id
  ).first()
  if order is None:
      raise HTTPException(status_code=404, detail="Not found")
  ```
- **验证方法**：以用户 A 令牌请求用户 B 的订单 ID，应返回 404；请求自己的订单应返回 200。

## 非阻断项（Medium / Low）

按同样格式列出，标注建议修复截止版本。

## 已核查但未见问题的项

列出已人工确认的 OWASP 条目与证据位置，避免"只报坏消息"。

## 扫描线索与人工核实记录

| 规则 | 位置 | 判定 | 理由 |
|---|---|---|---|
| SQL-CONCAT | `a.py:88` | 误报 | 常量拼接，无用户输入 |
