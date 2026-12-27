# SQL 审查报告模板

## 结论

- 门禁结论：`PASS` / `PASS WITH NOTES` / `BLOCK`
- 方言与版本：`<PostgreSQL 15 / MySQL 8.0>`
- 涉及表与数据量级：`<已知信息，未知则注明>`
- 阻断项数量：0

## 阻断项（Critical / High）

### [S-01] <标题> · Critical

- **语句**：`UPDATE orders SET status = 'cancelled'`（第 12 行）
- **风险**：缺少 WHERE 条件，将更新全表；大表上可能触发表锁与长事务。
- **等价/安全改写**：先加精确过滤条件并用 `SELECT COUNT(*)` 确认影响行数，再在事务内执行：
  ```sql
  BEGIN;
  UPDATE orders SET status = 'cancelled' WHERE id = :order_id AND status = 'pending';
  -- 核对 ROW_COUNT() = 1 后
  COMMIT;
  ```
- **验证**：`EXPLAIN` 命中主键索引；预演 `SELECT id FROM orders WHERE ...` 行数符合预期。

## 优化建议（Medium / Low）

按同样格式给出：原 SQL → 改写 SQL → 结果等价性说明 → EXPLAIN 关注点 → 索引维护成本。

## 需补充信息

- 缺少表结构与现有索引，无法判断是否需要新增复合索引；请提供 `SHOW CREATE TABLE` 或 `\d+ <table>`。
- 建议提供 `EXPLAIN (ANALYZE, BUFFERS)` 输出以确认实际扫描行数。
