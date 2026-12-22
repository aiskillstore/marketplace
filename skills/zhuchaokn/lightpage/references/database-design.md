# PostgreSQL 建表最佳实践

先看业务已有的表结构、查询和写入方式。以下是给 Agent 的设计建议，由业务显式声明字段、约束和触发器，可按场景取舍。

## 建表约定

| 项目 | 建议 |
|---|---|
| 主键 | 普通实体表用 `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`。PG 没有 `BIGINT UNSIGNED`。默认序列从正数递增，允许因回滚等原因跳号。关联表可用符合业务语义的组合主键。 |
| 审计时间 | 用 `create_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP` 和 `update_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`。PG 没有 MySQL 的列级 `ON UPDATE CURRENT_TIMESTAMP`。由业务在写入时更新，或在多条写入路径都需自动维护时显式声明 `BEFORE UPDATE` 触发器。 |
| 注释和编码 | 用 `COMMENT ON TABLE` 和 `COMMENT ON COLUMN` 记录表用途、状态枚举、单位或特殊值含义。MySQL 的 `utf8mb4` 对应 PG 的数据库级 `UTF8` 编码。可用 `SHOW server_encoding` 核对。 |
| 非空和默认值 | 业务必填字段用 `NOT NULL`，有合理初始值的字段再加 `DEFAULT`，例如 `status DEFAULT 'pending'`。`text` 同样可声明为必填。省略字段或显式写 `DEFAULT` 时会使用默认值，显式传入 `NULL` 时仍按字段的空值规则处理。 |
| 字符串 | 有业务上限时用 `varchar(n)`，由数据库校验长度。其余可用 `text`。表名和字段名用小写 `snake_case`，避免带引号的大小写混合名称。 |
| 索引 | 唯一索引用 `uniq_<table>_<column1>_<column2>`，普通索引用 `idx_<table>_<column1>_<column2>`。同一 schema 内名字要唯一，过长时保留含义并缩短到 63 字节以内。主键和 `UNIQUE` 约束已经有索引。 |

## 容易踩的坑

- **唯一性和重试**：需要防止重复提交时，把业务键或请求编号写进 `UNIQUE` 约束，再用 `INSERT … ON CONFLICT` 处理重试。先查再插在并发下仍可能插出重复记录。普通唯一约束默认允许多条 `NULL`，如果业务要求空值也视为相同，PG 15+ 可显式使用 `NULLS NOT DISTINCT`。
- **索引匹配查询**：先写出最常见的过滤、排序和分页条件，再排组合索引的列。例如按用户看最新记录，可评估 `(user_id, create_time DESC, id DESC)`。外键的引用方列不会自动建索引，频繁关联或删除父记录时应评估是否补建。用 `EXPLAIN` 核对实际查询。
- **时间和金额**：事件发生时间用 `TIMESTAMPTZ`，生日、业务日期用 `DATE`。金额用带精度的 `NUMERIC` 或约定最小货币单位的整数，并记录币种。向网页返回可能超过 JavaScript 安全整数范围的 `BIGINT` ID 时，用字符串传输。
- **结构化数据**：经常过滤、排序或需要校验的值优先用明确的列。扩展属性适合用 `JSONB`。有明确取值范围、数量下限或关联关系时，可以用 `CHECK` 或外键约束，按业务选择删除行为。
- **存量迁移**：先确认默认值、空值、重复值和旧客户端的兼容要求。大表先分批回填，再补约束。线上新增大索引可评估 `CREATE INDEX CONCURRENTLY`，它需要在事务块外单独运行。

## 提交前核对

1. 业务的主键、必填字段、缺省值和审计时间是否明确。
2. 最常见的查询和分页是否有匹配的索引，关联与去重是否有业务约束。
3. 作品访客通过哪些已授权的数据操作访问表，公开接口会返回哪些字段。
4. 当前 `lightpage db apply-table` 能否表达这份设计。表中的 PostgreSQL 写法用于设计参考。当前命令支持的字段类型和约束以实际接口为准。
