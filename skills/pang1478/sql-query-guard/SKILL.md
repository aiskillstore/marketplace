---
name: sql-query-guard
description: 对 SQL 查询做只读静态审查，识别全表扫描风险、索引失效、注入面与危险 DDL/DML，输出带风险等级、原因和改写建议的 Markdown 报告。当需要审查慢查询、优化 SELECT/JOIN/WHERE、检查 SQL 注入、做上线前 SQL 门禁，或提到 SQL 优化、执行计划、EXPLAIN、索引时使用。
license: MIT
compatibility: Python 3.8+（运行附带扫描脚本时）；支持常见 MySQL/PostgreSQL 风格 SQL
metadata:
  author: skill-forge
  version: "1.0.0"
  language: zh-CN
---

# SQL 查询审查与优化

## 适用场景

- 上线前检查新增 SQL / 迁移脚本的风险
- 排查慢查询，给出可验证的改写方案
- 审查动态拼装的 SQL 是否存在注入与绕过权限的风险

## 不适用场景

- 实际连库执行 EXPLAIN 或改索引（需用户明确授权并提供连接信息）
- 数据库选型、容灾与备份方案设计
- 生成攻击性 SQL 注入 payload

## 快速工作流

1. **收集上下文**：拿到 SQL 语句、目标数据库方言（MySQL / PostgreSQL / SQLite）、表规模与已有索引。缺方言时按 MySQL/PostgreSQL 通用规则处理并注明假设。
2. **跑静态检查**（只读、零依赖、不联网、不连库）：
   ```bash
   python3 scripts/analyze_sql.py <query.sql> --dialect postgresql
   ```
   支持多条语句与 `--format json`。脚本给的是线索，需结合表结构与实际执行计划确认。
3. **按 `references/rules.md` 逐项核实**：重点看
   - 是否具备可命中索引的过滤条件（避免对列套函数、前导通配符 LIKE、隐式类型转换）
   - JOIN 是否有明确 ON 条件且驱动表选择性高
   - 是否存在 `SELECT *`、无 LIMIT、深分页 `OFFSET`
   - `NOT IN` 与 NULL 语义、OR 导致索引失效
   - DDL/DML 是否缺少 WHERE 或事务边界
4. **给改写与验证方案**：用 `references/report-template.md` 输出。每条建议必须包含：改写后的 SQL、**对应的 `EXPLAIN` 关注点**（如 `type=ref`、`Using index`、扫描行数下降）、以及等价性说明（结果不能变）。
5. **明确边界**：如果不掌握表结构与统计信息，写"需 EXPLAIN 复核"，不要编造索引名或声称一定能提速多少倍。

## 高信号规则

- **先看结果等价性，再看性能**：任何改写都必须保证结果集不变（含 NULL、重复行、排序稳定性）。
- **优先让过滤条件命中索引**：`WHERE created_at >= ? AND created_at < ?` 优于 `WHERE DATE(created_at) = ?`。
- **区分 `NOT IN` 与 `NOT EXISTS`**：子查询结果含 NULL 时 `NOT IN` 返回空集，是正确性问题不只是性能问题。
- **分页避免大 OFFSET**：用基于游标的条件分页（`WHERE id > last_id ORDER BY id LIMIT n`）。
- **动态 SQL 一律参数化**：不要靠转义拼字符串；ORM 的原生 SQL 接口同样要绑定参数。
- **危险写操作二次确认**：`UPDATE`/`DELETE` 无 WHERE、`TRUNCATE`、`DROP` 必须标为阻断并提醒先备份。

## 关键陷阱

- 正则工具不理解完整 SQL 语法与方言差异，字符串字面量中的关键词会造成误报，**必须人工核实**。
- 加索引不是万能药：写入频繁的表需权衡索引维护成本；低选择性的列（如布尔状态）单独建索引常常无效。
- 不要在没有 `EXPLAIN ANALYZE` 的情况下承诺具体性能提升倍数。
- 报告中不要泄露真实表名以外的业务数据、样例值或连接串凭据。

## 延伸阅读

- `references/rules.md`：规则清单、索引失效模式与改写范式
- `references/report-template.md`：SQL 审查报告模板
