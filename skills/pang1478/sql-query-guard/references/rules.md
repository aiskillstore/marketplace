# SQL 审查规则与改写范式

## 索引失效的六种常见写法

| 反模式 | 为什么慢 | 改写 |
|---|---|---|
| `WHERE DATE(created_at) = '2026-12-26'` | 列上套函数，B+Tree 索引失效 | `WHERE created_at >= '2026-12-26' AND created_at < '2026-12-27'` |
| `WHERE name LIKE '%abc'` | 前导通配符无法利用最左前缀 | 全文索引 / 倒排索引 / 后缀冗余列 |
| `WHERE user_id = '123'`（列为 int） | 隐式类型转换 | 参数保持 int 类型 |
| `WHERE a = 1 OR b = 2` | 优化器可能放弃索引 | `UNION ALL` 或复合索引/位图索引 |
| `WHERE status != 1`（低选择性） | 可能触发全表扫描 | 结合高选择性条件并缩小扫描范围 |
| `SELECT *` + 大 OFFSET | 回表多、丢弃大量行 | 覆盖索引 + 游标分页 |

## 正确性与性能同样重要

- `NOT IN (SELECT ...)` 遇到 NULL 结果为空集；`NOT EXISTS` 无此问题。
- `LEFT JOIN` 后把右表条件写在 `WHERE` 里会退化为 `INNER JOIN`；右表过滤条件应放 `ON`。
- `COUNT(*)` 与 `COUNT(col)` 不同：后者不计 NULL。
- 多表 JOIN 字段字符集/排序规则不一致会导致索引失效。
- 分页 `ORDER BY` 的字段应与过滤条件组成联合索引，避免 filesort。

## 动态 SQL 安全

- 参数化只解决值，不解决表名/列名/排序方向：后三者必须用**白名单映射**，不可直接拼接请求参数。
- 最小权限账号：应用账号不应拥有 DDL 或跨库读权限。
- 批作业与导出查询设置 Statement Timeout 与最大返回行数。

## EXPLAIN 关注点

- MySQL：`type` 至少到 `range`/`ref`，避免 `ALL`；`Extra` 避免 `Using filesort` / `Using temporary`（大数据量时）；关注 `rows` 估算。
- PostgreSQL：`Seq Scan` 在大表上需复核；关注 `Index Scan` / `Index Only Scan`、`Buffers: shared hit/read`、`actual rows` 与估算偏差。
- 任何改写都要用真实数据量与参数分布验证，不能只看小表测试库。
