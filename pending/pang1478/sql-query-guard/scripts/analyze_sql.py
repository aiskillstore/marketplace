#!/usr/bin/env python3
"""SQL 静态风险线索扫描器（只读、零依赖、不联网、不连库）。

按语句拆分并输出待核实线索；不做语法解析，不保证零误报。
"""
import argparse
import json
import re
import sys

# (规则ID, 严重度, 标题, 正则, 建议)
RULES = [
    ("SELECT-STAR", "Medium", "使用 SELECT *", re.compile(r"(?i)\bSELECT\s+\*"),
     "显式列出所需字段，减少回表与网络传输，并避免新增列导致下游结构变化"),
    ("NO-LIMIT", "Medium", "SELECT 未见 LIMIT", re.compile(r"(?i)^\s*SELECT\b(?![\s\S]*?\bLIMIT\b)"),
     "确认是否有分页/上限，避免一次返回全量行"),
    ("LEADING-WILDCARD", "High", "LIKE 前导通配符导致索引失效", re.compile(r"(?i)\bLIKE\s+['\"]%"),
     "改用后缀匹配、全文检索或倒排索引"),
    ("FUNCTION-ON-COLUMN", "High", "WHERE 中对列套函数", re.compile(r"(?i)\bWHERE\b[^;]*?\b(DATE|YEAR|MONTH|LOWER|UPPER|TRIM|CAST|SUBSTR|SUBSTRING)\s*\([^)]*\b\w+\b[^)]*\)"),
     "改写为范围条件（如 >= start AND < end），让列可直接命中索引"),
    ("NOT-IN", "High", "使用 NOT IN（NULL 语义陷阱 + 性能）", re.compile(r"(?i)\bNOT\s+IN\s*\("),
     "核对子查询是否可能含 NULL；优先考虑 NOT EXISTS 或 LEFT JOIN ... IS NULL"),
    ("OR-IN-WHERE", "Medium", "WHERE 含 OR", re.compile(r"(?i)\bWHERE\b[^;]*?\bOR\b"),
     "确认各分支是否都能命中索引；必要时拆为 UNION ALL 或改写为 IN"),
    ("IMPLICIT-CAST", "Medium", "疑似隐式类型转换", re.compile(r"(?i)\b\w+\s*(=|<>|!=)\s*['\"][0-9]+['\"]|\b\w+\s*(=|<>|!=)\s*[0-9]+"),
     "确认列类型与参数类型一致，避免字符串列与数字比较导致索引失效"),
    ("LARGE-OFFSET", "High", "大 OFFSET 深分页", re.compile(r"(?i)\bOFFSET\s+([1-9]\d{3,})\b"),
     "改用游标分页 WHERE id > last_id ORDER BY id LIMIT n"),
    ("DANGEROUS-DML", "Critical", "UPDATE/DELETE 缺少 WHERE", re.compile(r"(?i)^\s*(UPDATE|DELETE)\b(?![\s\S]*?\bWHERE\b)"),
     "阻断：先确认是否误操作，执行前备份并限定事务范围"),
    ("DANGEROUS-DDL", "Critical", "DROP / TRUNCATE 语句", re.compile(r"(?i)^\s*(DROP|TRUNCATE)\b"),
     "阻断：需变更审批、回滚脚本与备份确认"),
    ("STRING-CONCAT", "High", "疑似字符串拼接构造 SQL", re.compile(r"(\+\s*\w+|f['\"][^'\"]*\{|\$\{|\?\s*\+)"),
     "改用参数化查询/预编译语句，禁止拼接用户输入"),
]


def split_statements(text):
    """按分号拆分，忽略单引号字符串内的分号。"""
    out, buf, in_str = [], [], False
    for ch in text:
        if ch == "'":
            in_str = not in_str
        if ch == ";" and not in_str:
            stmt = "".join(buf).strip()
            if stmt:
                out.append(stmt)
            buf = []
        else:
            buf.append(ch)
    tail = "".join(buf).strip()
    if tail:
        out.append(tail)
    return out


def analyze(sql, dialect):
    findings = []
    for idx, stmt in enumerate(split_statements(sql), 1):
        snippet = re.sub(r"\s+", " ", stmt).strip()
        for rid, severity, title, pattern, advice in RULES:
            if rid == "STRING-CONCAT" and not re.search(r"(?i)\b(SELECT|INSERT|UPDATE|DELETE)\b", snippet):
                continue
            m = pattern.search(snippet)
            if m:
                line = sql[:sql.find(stmt)].count("\n") + 1
                findings.append({
                    "statement": idx, "line": line, "rule": rid, "severity": severity,
                    "title": title, "match": m.group(0)[:120], "advice": advice,
                    "dialect": dialect, "snippet": snippet[:220]
                })
    order = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}
    findings.sort(key=lambda f: (-order[f["severity"]], f["statement"], f["rule"]))
    return findings


def main():
    ap = argparse.ArgumentParser(description="SQL 静态风险线索扫描器（只读）")
    ap.add_argument("path", nargs="?", help="SQL 文件路径；不传则从 stdin 读取")
    ap.add_argument("--dialect", default="generic", choices=["generic", "mysql", "postgresql", "sqlite"])
    ap.add_argument("--format", choices=["markdown", "json"], default="markdown")
    args = ap.parse_args()
    if args.path:
        with open(args.path, "r", encoding="utf-8", errors="replace") as fh:
            sql = fh.read()
    else:
        sql = sys.stdin.read()
    findings = analyze(sql, args.dialect)
    if args.format == "json":
        print(json.dumps({"dialect": args.dialect, "count": len(findings), "findings": findings},
                         ensure_ascii=False, indent=2))
    else:
        print(f"# SQL 静态风险线索（共 {len(findings)} 条，需结合表结构与 EXPLAIN 核实）\n")
        if not findings:
            print("未命中预设规则；仍建议对高频/大数据量查询执行 EXPLAIN ANALYZE。")
        for f in findings:
            print(f"- [{f['severity']}] 语句 #{f['statement']} 第 {f['line']} 行 `{f['rule']}` {f['title']}")
            print(f"  - 命中：`{f['match']}`")
            print(f"  - 建议：{f['advice']}")
        print("\n> 规则基于文本匹配，字符串字面量与注释可能误报；改写前务必验证结果等价性。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
