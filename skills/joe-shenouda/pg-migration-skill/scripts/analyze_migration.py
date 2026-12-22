#!/usr/bin/env python3
"""Deterministic PostgreSQL migration lock-hazard analyzer (stdlib only).

Static, read-only analysis. It never connects to a database and never executes
SQL. Exit codes: 0 = no findings at or above --fail-on (default: critical),
1 = findings at or above threshold, 2 = usage, config, or input error.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable

VERSION = "0.3.0"
PROJECT_URL = "https://github.com/joe-shenouda/pg-migration-skill"
SEVERITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "WARN": 2}
FAIL_ON_ORDER = {"critical": 0, "high": 1, "warn": 2}
SKIP_DIRS = {
    ".git", ".hg", ".svn", "node_modules", ".venv", "venv", "__pycache__",
    ".next", "dist", "build", "coverage", ".tox", ".mypy_cache", ".pytest_cache",
}

RULE_CATALOG: list[dict[str, str]] = [
    {
        "rule_id": "PG001",
        "title": "Blocking CREATE INDEX",
        "severity": "CRITICAL",
        "summary": "CREATE INDEX without CONCURRENTLY takes a SHARE lock and blocks all writes.",
        "remediation": "Use CREATE INDEX CONCURRENTLY outside a transaction block.",
    },
    {
        "rule_id": "PG002",
        "title": "Constraint added without NOT VALID / USING INDEX",
        "severity": "CRITICAL",
        "summary": "CHECK, FOREIGN KEY, or NOT NULL constraints validate existing rows under a blocking lock; UNIQUE, PRIMARY KEY, and EXCLUDE build an index under ACCESS EXCLUSIVE.",
        "remediation": "Add CHECK, FOREIGN KEY, and (PG18+) NOT NULL constraints with NOT VALID first, then run ALTER TABLE ... VALIDATE CONSTRAINT ... as a separate statement. Build UNIQUE/PRIMARY KEY indexes with CREATE UNIQUE INDEX CONCURRENTLY, then attach them with USING INDEX.",
    },
    {
        "rule_id": "PG003",
        "title": "Column type change needs rewrite review",
        "severity": "CRITICAL",
        "summary": "ALTER COLUMN ... TYPE takes ACCESS EXCLUSIVE. Many type changes rewrite the heap and rebuild indexes; binary-coercible widenings may avoid a heap rewrite but still require review.",
        "remediation": "Review the cast before deploying. Binary-coercible widenings such as varchar(50) to varchar(100) or text may avoid a heap rewrite but still take ACCESS EXCLUSIVE and may rebuild indexes. True rewrites such as integer to bigint need expand-and-contract: add a new column, dual-write, backfill in batches, switch reads, then remove the old column.",
    },
    {
        "rule_id": "PG004",
        "title": "Blocking DROP INDEX",
        "severity": "HIGH",
        "summary": "DROP INDEX without CONCURRENTLY takes ACCESS EXCLUSIVE on the table, blocking reads and writes.",
        "remediation": "Use DROP INDEX CONCURRENTLY outside a transaction block.",
    },
    {
        "rule_id": "PG005",
        "title": "ALTER TABLE without lock_timeout",
        "severity": "HIGH",
        "summary": "ALTER TABLE without an active lock_timeout can queue every later query behind a blocked ACCESS EXCLUSIVE lock request.",
        "remediation": "Set lock_timeout before DDL, e.g. SET lock_timeout = '2s' (and a matching statement_timeout) so blocked DDL fails fast.",
    },
    {
        "rule_id": "PG006",
        "title": "CONCURRENTLY inside a transaction block",
        "severity": "CRITICAL",
        "summary": "CREATE/DROP INDEX CONCURRENTLY cannot run inside a transaction block and fails at runtime.",
        "remediation": "Run CREATE/DROP INDEX CONCURRENTLY as its own migration outside BEGIN ... COMMIT and disable transactional migration wrapping for it.",
    },
    {
        "rule_id": "PG007",
        "title": "Table-rewriting ADD COLUMN",
        "severity": "CRITICAL",
        "summary": "A volatile DEFAULT, SERIAL/BIGSERIAL/SMALLSERIAL type, or stored generated column forces a full table and index rewrite under ACCESS EXCLUSIVE.",
        "remediation": "Add the column nullable, backfill in batches, then set the default and NOT NULL in later steps. Avoid SERIAL/STORED generated columns on large existing tables.",
    },
    {
        "rule_id": "PG008",
        "title": "Breaking DROP COLUMN or RENAME",
        "severity": "HIGH",
        "summary": "Dropping or renaming a column breaks running application versions that still reference the old name.",
        "remediation": "Use expand-and-contract: stop using the old column and ship that release before dropping or renaming it in a later migration.",
    },
    {
        "rule_id": "PG009",
        "title": "Destructive DROP TABLE",
        "severity": "CRITICAL",
        "summary": "DROP TABLE takes ACCESS EXCLUSIVE, removes data irreversibly, and breaks running code that still references the table.",
        "remediation": "Remove all application references in an earlier release, archive or back up the data, wait one deployment window, then drop the table in a dedicated migration.",
    },
    {
        "rule_id": "PG010",
        "title": "Blocking TRUNCATE TABLE",
        "severity": "CRITICAL",
        "summary": "TRUNCATE takes ACCESS EXCLUSIVE, is irreversible without a backup, and cannot be easily batched or throttled.",
        "remediation": "Use a batched DELETE with a WHERE clause and commit between batches, or archive data first and truncate only during a planned maintenance window.",
    },
    {
        "rule_id": "PG011",
        "title": "Full-table UPDATE or DELETE without WHERE",
        "severity": "HIGH",
        "summary": "An UPDATE or DELETE without a top-level WHERE rewrites or removes every row in one transaction and holds row locks until commit.",
        "remediation": "Backfill or delete in small batches with a deterministic WHERE predicate (for example by primary key or ctid), committing between batches.",
    },
    {
        "rule_id": "PG012",
        "title": "ADD COLUMN NOT NULL without DEFAULT",
        "severity": "HIGH",
        "summary": "Adding a NOT NULL column without a DEFAULT fails on any non-empty table (even on PostgreSQL 11+).",
        "remediation": "Add the column nullable, backfill existing rows in batches, then set NOT NULL in a later step. A constant DEFAULT is metadata-only on PostgreSQL 11+.",
    },
    {
        "rule_id": "PG013",
        "title": "SET NOT NULL without validated proof",
        "severity": "HIGH",
        "summary": "SET NOT NULL scans the whole table under ACCESS EXCLUSIVE unless a validated CHECK constraint already proves that no NULLs exist.",
        "remediation": "On PostgreSQL 14-17, add CHECK (column IS NOT NULL) NOT VALID, VALIDATE CONSTRAINT, then SET NOT NULL and drop the temporary CHECK. On PostgreSQL 18+, add a NOT NULL table constraint NOT VALID and validate it separately.",
    },
    {
        "rule_id": "PG014",
        "title": "Blocking REINDEX",
        "severity": "HIGH",
        "summary": "REINDEX without CONCURRENTLY blocks writes and can block reads that use the index while the index is rebuilt.",
        "remediation": "Use REINDEX INDEX/TABLE ... CONCURRENTLY outside a transaction block, or rebuild with CREATE INDEX CONCURRENTLY and drop the old index concurrently.",
    },
    {
        "rule_id": "PG015",
        "title": "Table-rewriting maintenance (VACUUM FULL / CLUSTER)",
        "severity": "HIGH",
        "summary": "VACUUM FULL and CLUSTER take ACCESS EXCLUSIVE and rewrite the entire table, blocking reads and writes for the whole run.",
        "remediation": "Use plain VACUUM or an online rewrite tool such as pg_repack, or schedule VACUUM FULL/CLUSTER in a maintenance window with a short lock_timeout.",
    },
]
RULE_BY_ID = {rule["rule_id"]: rule for rule in RULE_CATALOG}

# ----------------------------- SQL tokenizer -----------------------------

DOLLAR_TAG_RE = re.compile(r"\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$")
STRING_LITERAL_RE = re.compile(r"'(?:[^'\\]|\\.|'')*'")

ALTER_TABLE_RE = re.compile(r"^ALTER\s+TABLE\b", re.IGNORECASE)
CREATE_INDEX_RE = re.compile(
    r"\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)", re.IGNORECASE
)
DROP_INDEX_RE = re.compile(r"\bDROP\s+INDEX\s+(?!CONCURRENTLY\b)", re.IGNORECASE)
CONCURRENT_INDEX_RE = re.compile(
    r"\b(?:CREATE\s+(?:UNIQUE\s+)?INDEX|DROP\s+INDEX)\s+CONCURRENTLY\b",
    re.IGNORECASE,
)
ALTER_COLUMN_TYPE_RE = re.compile(
    r"\bALTER\s+(?:COLUMN\s+)?\S+\s+(?:SET\s+DATA\s+)?TYPE\b", re.IGNORECASE
)
ALTER_COLUMN_SET_NOT_NULL_RE = re.compile(
    r"\bALTER\s+(?:COLUMN\s+)?(\S+)\s+SET\s+NOT\s+NULL\b", re.IGNORECASE
)
ADD_CONSTRAINT_RE = re.compile(
    r"\bADD\s+(?:CONSTRAINT\s+\S+\s+)?"
    r"(CHECK|FOREIGN\s+KEY|UNIQUE|PRIMARY\s+KEY|EXCLUDE|NOT\s+NULL)\b",
    re.IGNORECASE,
)
ADD_COLUMN_HEAD_RE = re.compile(
    r"\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"
    r"(?!(?:CONSTRAINT|CHECK|FOREIGN|UNIQUE|PRIMARY|EXCLUDE|NOT\s+NULL)\b)"
    r"(\S+)\s+([\s\S]+)$",
    re.IGNORECASE,
)
SERIAL_COLUMN_RE = re.compile(
    r"\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?"
    r"(?!(?:CONSTRAINT|CHECK|FOREIGN|UNIQUE|PRIMARY|EXCLUDE)\b)"
    r"\S+\s+(?:SMALL|BIG)?SERIAL\b",
    re.IGNORECASE,
)
STORED_GENERATED_RE = re.compile(
    r"\bGENERATED\s+(?:ALWAYS\s+)?AS\s*\([\s\S]*?\)\s*STORED\b", re.IGNORECASE
)
VOLATILE_FUNCTION_RE = re.compile(
    r"\b(?:clock_timestamp|timeofday|random|gen_random_uuid|"
    r"uuid_generate_v1|uuid_generate_v4|nextval|txid_current|setval)\s*\(",
    re.IGNORECASE,
)
BREAKING_ALTER_RE = re.compile(
    r"\bDROP\s+(?:COLUMN\s+)?(?:IF\s+EXISTS\s+)?"
    r"(?!CONSTRAINT\b|DEFAULT\b|NOT\s+NULL\b|EXPRESSION\b|IDENTITY\b)\S+"
    r"|\bRENAME\s+(?:COLUMN\s+\S+\s+TO\s+\S+|TO\s+\S+|"
    r"(?!CONSTRAINT\b)\S+\s+TO\s+\S+)",
    re.IGNORECASE,
)
VALIDATE_CONSTRAINT_RE = re.compile(r"\bVALIDATE\s+CONSTRAINT\s+(\S+)", re.IGNORECASE)
CHECK_DEF_RE = re.compile(
    r"\bADD\s+CONSTRAINT\s+(\S+)\s+CHECK\s*\(([\s\S]*)\)", re.IGNORECASE
)
NOT_NULL_PROOF_RE = re.compile(
    r"^\(*\s*(?:(\w+)\s+IS\s+NOT\s+NULL|NOT\s*\(\s*(\w+)\s+IS\s+NULL\s*\))\s*\)*$",
    re.IGNORECASE,
)
SET_LOCK_TIMEOUT_RE = re.compile(
    r"^SET\s+(?:(LOCAL|SESSION)\s+)?lock_timeout\s*(?:=|TO)\s*(.+)$", re.IGNORECASE
)
RESET_LOCK_TIMEOUT_RE = re.compile(r"^RESET\s+(?:lock_timeout|ALL)\s*$", re.IGNORECASE)
BEGIN_RE = re.compile(
    r"^(?:BEGIN(?:\s+(?:WORK|TRANSACTION))?|START\s+TRANSACTION)\s*$", re.IGNORECASE
)
END_TX_RE = re.compile(
    r"^(?:COMMIT(?:\s+(?:WORK|TRANSACTION))?|END(?:\s+(?:WORK|TRANSACTION))?|"
    r"ROLLBACK(?:\s+(?:WORK|TRANSACTION))?)\s*$",
    re.IGNORECASE,
)
INLINE_DIRECTIVE_RE = re.compile(
    r"--\s*pg-migration-skill:\s*(ignore-next-line|ignore)\s+"
    r"((?:PG\d{3}\s*,\s*)*PG\d{3})\s+reason:\s*(\S[^\r\n]*)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Finding:
    rule_id: str
    severity: str
    lock_level: str
    line: int
    statement: str
    remediation: str


def _blank(buf: list[str], start: int, end: int, fill: str = " ") -> None:
    for k in range(start, min(end, len(buf))):
        if buf[k] not in "\r\n":
            buf[k] = fill


def clean_sql(sql: str) -> str:
    """Return a same-length copy with comments and dollar bodies blanked."""
    out = list(sql)
    n = len(sql)
    i = 0
    while i < n:
        c = sql[i]
        if c == "-" and i + 1 < n and sql[i + 1] == "-":
            j = sql.find("\n", i)
            if j == -1:
                j = n
            _blank(out, i, j)
            i = j
            continue
        if c == "/" and i + 1 < n and sql[i + 1] == "*":
            depth = 1
            j = i + 2
            while j < n and depth:
                if sql.startswith("/*", j):
                    depth += 1
                    j += 2
                elif sql.startswith("*/", j):
                    depth -= 1
                    j += 2
                else:
                    j += 1
            _blank(out, i, j)
            i = j
            continue
        if c == "$":
            m = DOLLAR_TAG_RE.match(sql, i)
            if m:
                tag = m.group(0)
                j = sql.find(tag, m.end())
                end = n if j == -1 else j + len(tag)
                _blank(out, i, end)
                i = end
                continue
        if c == "'":
            j = i + 1
            while j < n:
                if sql[j] == "\\" and j + 1 < n:
                    j += 2
                    continue
                if sql[j] == "'":
                    if j + 1 < n and sql[j + 1] == "'":
                        j += 2
                        continue
                    j += 1
                    break
                j += 1
            i = j
            continue
        if c == '"':
            j = i + 1
            closed = False
            while j < n:
                if sql[j] == '"':
                    if j + 1 < n and sql[j + 1] == '"':
                        j += 2
                        continue
                    closed = True
                    break
                j += 1
            inner_end = j if not closed else j + 1
            _blank(out, i + 1, max(i + 1, inner_end - (1 if closed else 0)), "x")
            i = j + 1 if closed else n
            continue
        i += 1
    return "".join(out)


def _skip_single(cleaned: str, i: int) -> int:
    n = len(cleaned)
    j = i + 1
    while j < n:
        if cleaned[j] == "\\" and j + 1 < n:
            j += 2
            continue
        if cleaned[j] == "'":
            if j + 1 < n and cleaned[j + 1] == "'":
                j += 2
                continue
            return j + 1
        j += 1
    return n


def _skip_double(cleaned: str, i: int) -> int:
    n = len(cleaned)
    j = i + 1
    while j < n:
        if cleaned[j] == '"':
            if j + 1 < n and cleaned[j + 1] == '"':
                j += 2
                continue
            return j + 1
        j += 1
    return n


def split_statements(cleaned: str) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    n = len(cleaned)
    start = 0
    i = 0
    while i < n:
        c = cleaned[i]
        if c == "'":
            i = _skip_single(cleaned, i)
            continue
        if c == '"':
            i = _skip_double(cleaned, i)
            continue
        if c == ";":
            spans.append((start, i))
            start = i + 1
        i += 1
    spans.append((start, n))
    return spans


def split_top_level(text: str) -> list[str]:
    parts: list[str] = []
    depth = 0
    start = 0
    for i, ch in enumerate(text):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        elif ch == "," and depth == 0:
            parts.append(text[start:i])
            start = i + 1
    parts.append(text[start:])
    return parts


def _normalize(text: str) -> str:
    return " ".join(text.split())


def _mask_literals(text: str) -> str:
    return STRING_LITERAL_RE.sub("'s'", text)


def _display(sql: str, start: int, end: int, limit: int = 160) -> str:
    snippet = _normalize(sql[start:end])
    return snippet if len(snippet) <= limit else snippet[: limit - 3].rstrip() + "..."


def _finding(
    rule_id: str, severity: str, lock_level: str, line: int, statement: str, remediation: str
) -> Finding:
    return Finding(rule_id, severity, lock_level, line, statement, remediation)


def _norm_ident(raw: str) -> str:
    return raw.strip().strip(",;").strip('"').strip(chr(96)).lower()


def _table_keys(token: str) -> tuple[str, str]:
    token = _norm_ident(token)
    base = token.split(".")[-1].strip('"')
    return token, base


def _is_fresh(token: str | None, created: set[str]) -> bool:
    if not token or not created:
        return False
    full, base = _table_keys(token)
    return full in created or base in created


def _table_from_alter(kw: str) -> str | None:
    m = re.match(r"^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?([^\s;]+)", kw, re.I)
    return _norm_ident(m.group(1)) if m else None


def _table_from_create(kw: str) -> str | None:
    m = re.match(
        r"^CREATE\s+(?:(?:GLOBAL|LOCAL)\s+)?(?:TEMP(?:ORARY)?\s+|UNLOGGED\s+)?"
        r"TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)",
        kw,
        re.I,
    )
    return _norm_ident(m.group(1)) if m else None


def _table_from_create_index(kw: str) -> str | None:
    m = re.search(r"\bON\s+(?:ONLY\s+)?([^\s(]+)", kw, re.I)
    return _norm_ident(m.group(1)) if m else None


def _table_from_write(kw: str) -> str | None:
    m = re.match(r"^(?:UPDATE|DELETE\s+FROM)\s+(?:ONLY\s+)?([^\s;]+)", kw, re.I)
    return _norm_ident(m.group(1)) if m else None


def _table_from_reindex(kw: str) -> str | None:
    m = re.search(r"\bREINDEX\b[\s\S]*?\bTABLE\s+(?:CONCURRENTLY\s+)?([^\s;]+)", kw, re.I)
    return _norm_ident(m.group(1)) if m else None


def _table_from_cluster(kw: str) -> str | None:
    m = re.match(r"^CLUSTER\s+(?:VERBOSE\s+)?(?:\([^)]*\)\s*)?([^\s;]+)", kw, re.I)
    if not m:
        return None
    candidate = _norm_ident(m.group(1))
    if candidate.upper() in {"USING", ";"} or candidate.startswith("("):
        return None
    return candidate


def _tables_from_drop_or_truncate(kw: str) -> list[str]:
    m = re.match(
        r"^(?:DROP\s+TABLE|TRUNCATE(?:\s+TABLE)?)\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(.+)$",
        kw,
        re.I,
    )
    if not m:
        return []
    rest = re.split(r"\b(?:RESTART|CONTINUE|CASCADE|RESTRICT)\b", m.group(1), flags=re.I)[0]
    tables = []
    for part in rest.split(","):
        token = _norm_ident(part.strip())
        if token and token not in {"IDENTITY", "RESTART", "CONTINUE"}:
            tables.append(token)
    return tables


def _has_top_level_where(kw: str) -> bool:
    depth = 0
    for m in re.finditer(r"[()]|\bWHERE\b", kw, re.I):
        text = m.group(0)
        if text == "(":
            depth += 1
        elif text == ")":
            depth = max(0, depth - 1)
        elif depth == 0:
            return True
    return False


def _where_is_trivial(kw: str) -> bool:
    return bool(re.search(r"\bWHERE\s+(?:TRUE|1\s*=\s*1|'s'\s*=\s*'s')\s*$", kw, re.I))


def _not_null_proof_column(expr: str) -> str | None:
    cleaned = re.sub(r"\bNOT\s+VALID\b\s*$", "", expr.strip(), flags=re.I).strip()
    m = NOT_NULL_PROOF_RE.match(cleaned)
    if not m:
        return None
    col = (m.group(1) or m.group(2) or "").strip('"').strip(chr(96)).lower()
    return col or None


def _collect_inline_suppressions(sql: str) -> dict[int, set[str]]:
    lines = sql.splitlines()
    directives: list[tuple[str, set[str], int]] = []
    for lineno, line in enumerate(lines, start=1):
        m = INLINE_DIRECTIVE_RE.search(line)
        if not m:
            continue
        rules = {r.strip().upper() for r in m.group(2).split(",") if r.strip()}
        known = {r for r in rules if r in RULE_BY_ID}
        if known:
            directives.append((m.group(1).lower(), known, lineno))
    suppressed: dict[int, set[str]] = {}
    for mode, rules, lineno in directives:
        if mode == "ignore":
            suppressed.setdefault(lineno, set()).update(rules)
            continue
        target = None
        for j in range(lineno + 1, len(lines) + 1):
            stripped = lines[j - 1].strip()
            if not stripped or stripped.startswith("--"):
                continue
            target = j
            break
        if target is not None:
            suppressed.setdefault(target, set()).update(rules)
    return suppressed


# ----------------------------- Analysis core -----------------------------


def analyze_sql(
    sql: str,
    assume_transaction: bool = False,
    ignore_rules: Iterable[str] | None = None,
    apply_inline_suppressions: bool = True,
) -> list[Finding]:
    """Return lock-hazard findings for a PostgreSQL migration script."""
    cleaned = clean_sql(sql)
    findings: list[Finding] = []

    in_transaction = bool(assume_transaction)
    lock_timeout_active = False
    lock_timeout_is_local = False
    created_tables: set[str] = set()
    check_defs: dict[tuple[str, str], str] = {}
    validated_proofs: set[tuple[str, str]] = set()
    inline_suppressed = _collect_inline_suppressions(sql) if apply_inline_suppressions else {}
    ignored = {r.upper() for r in (ignore_rules or [])}

    for start, end in split_statements(cleaned):
        raw_clean = cleaned[start:end]
        if not raw_clean.strip():
            continue
        leading = len(raw_clean) - len(raw_clean.lstrip())
        pos = start + leading
        stmt_clean = raw_clean.strip()
        stmt_end = pos + len(stmt_clean)
        line = sql.count("\n", 0, pos) + 1
        statement = _display(sql, pos, stmt_end)
        kw = _normalize(_mask_literals(stmt_clean))
        clean_norm = _normalize(stmt_clean)

        if BEGIN_RE.match(clean_norm):
            in_transaction = True
            continue
        if END_TX_RE.match(clean_norm):
            in_transaction = False
            if lock_timeout_is_local:
                lock_timeout_active = False
                lock_timeout_is_local = False
            continue
        m_set = SET_LOCK_TIMEOUT_RE.match(clean_norm)
        if m_set:
            scope = (m_set.group(1) or "SESSION").upper()
            value = m_set.group(2).strip().strip("'\"").lower()
            is_disabled = value in {"0", "0ms", "0s", "default"}
            if scope == "LOCAL" and not in_transaction:
                lock_timeout_active = False
                lock_timeout_is_local = False
            elif is_disabled:
                lock_timeout_active = False
                lock_timeout_is_local = False
            else:
                lock_timeout_active = True
                lock_timeout_is_local = scope == "LOCAL"
            continue
        if RESET_LOCK_TIMEOUT_RE.match(clean_norm):
            lock_timeout_active = False
            lock_timeout_is_local = False
            continue

        created = _table_from_create(kw)
        if created:
            full, base = _table_keys(created)
            created_tables.add(full)
            created_tables.add(base)

        is_alter_table = bool(ALTER_TABLE_RE.match(kw))
        alter_table = _table_from_alter(kw) if is_alter_table else None
        fresh_alter = _is_fresh(alter_table, created_tables)
        is_concurrent_index = bool(CONCURRENT_INDEX_RE.search(kw))

        if CREATE_INDEX_RE.search(kw):
            index_table = _table_from_create_index(kw)
            if not _is_fresh(index_table, created_tables):
                findings.append(_finding(
                    "PG001", "CRITICAL", "SHARE (blocks all writes)", line, statement,
                    "Use CREATE INDEX CONCURRENTLY outside a transaction block.",
                ))

        if DROP_INDEX_RE.search(kw):
            findings.append(_finding(
                "PG004", "HIGH", "ACCESS EXCLUSIVE (blocks reads and writes)", line, statement,
                "Use DROP INDEX CONCURRENTLY outside a transaction block.",
            ))

        if is_concurrent_index and in_transaction:
            findings.append(_finding(
                "PG006", "CRITICAL", "N/A (statement fails inside a transaction block)", line, statement,
                "Run CREATE/DROP INDEX CONCURRENTLY as its own migration outside BEGIN ... COMMIT "
                "and disable transactional migration wrapping for it.",
            ))

        if re.match(r"^DROP\s+TABLE\b", kw, re.I):
            tables = _tables_from_drop_or_truncate(kw)
            if not tables or any(not _is_fresh(t, created_tables) for t in tables):
                findings.append(_finding(
                    "PG009", "CRITICAL", "ACCESS EXCLUSIVE (irreversible data loss)", line, statement,
                    "Remove all application references in an earlier release, archive or back up the data, "
                    "wait one deployment window, then drop the table in a dedicated migration.",
                ))
        if re.match(r"^TRUNCATE\b", kw, re.I):
            tables = _tables_from_drop_or_truncate(kw)
            if not tables or any(not _is_fresh(t, created_tables) for t in tables):
                findings.append(_finding(
                    "PG010", "CRITICAL", "ACCESS EXCLUSIVE (irreversible data removal)", line, statement,
                    "Use a batched DELETE with a WHERE clause and commit between batches, or archive data "
                    "first and truncate only during a planned maintenance window.",
                ))

        if re.match(r"^(?:UPDATE|DELETE\s+FROM)\b", kw, re.I):
            write_table = _table_from_write(kw)
            if not _is_fresh(write_table, created_tables):
                has_where = _has_top_level_where(kw) and not _where_is_trivial(kw)
                if not has_where:
                    findings.append(_finding(
                        "PG011", "HIGH", "ROW EXCLUSIVE (full-table write holds locks until commit)",
                        line, statement,
                        "Backfill or delete in small batches with a deterministic WHERE predicate "
                        "(for example by primary key or ctid), committing between batches.",
                    ))

        if re.match(r"^REINDEX\b", kw, re.I) and not re.search(r"\bCONCURRENTLY\b", kw, re.I):
            reindex_table = _table_from_reindex(kw)
            if not _is_fresh(reindex_table, created_tables):
                findings.append(_finding(
                    "PG014", "HIGH", "ACCESS EXCLUSIVE / SHARE (blocks reads or writes during rebuild)",
                    line, statement,
                    "Use REINDEX INDEX/TABLE ... CONCURRENTLY outside a transaction block, or rebuild "
                    "with CREATE INDEX CONCURRENTLY and drop the old index concurrently.",
                ))

        if (re.match(r"^VACUUM\b", kw, re.I) and re.search(r"\bFULL\b", kw, re.I)) or re.match(
            r"^CLUSTER\b", kw, re.I
        ):
            maintenance_table = _table_from_cluster(kw) if re.match(r"^CLUSTER\b", kw, re.I) else None
            if not _is_fresh(maintenance_table, created_tables):
                findings.append(_finding(
                    "PG015", "HIGH", "ACCESS EXCLUSIVE (rewrites table and blocks all access)",
                    line, statement,
                    "Use plain VACUUM or an online rewrite tool such as pg_repack, or schedule "
                    "VACUUM FULL/CLUSTER in a maintenance window with a short lock_timeout.",
                ))

        if is_alter_table and not fresh_alter:
            chunks = split_top_level(kw)

            for chunk in chunks:
                m_check = CHECK_DEF_RE.search(chunk)
                if m_check:
                    cname = _norm_ident(m_check.group(1))
                    col = _not_null_proof_column(m_check.group(2))
                    if alter_table and cname and col:
                        full, base = _table_keys(alter_table)
                        check_defs[(full, cname)] = col
                        check_defs[(base, cname)] = col

            m_validate = VALIDATE_CONSTRAINT_RE.search(kw)
            if alter_table and m_validate:
                cname = _norm_ident(m_validate.group(1))
                full, base = _table_keys(alter_table)
                col = check_defs.get((full, cname)) or check_defs.get((base, cname))
                if col:
                    validated_proofs.add((full, col))
                    validated_proofs.add((base, col))

            for chunk in chunks:
                m_con = ADD_CONSTRAINT_RE.search(chunk)
                if not m_con:
                    continue
                con_type = _normalize(m_con.group(1)).upper()
                tail = chunk[m_con.end():]
                if re.search(r"\bNOT\s+VALID\b", tail, re.IGNORECASE):
                    continue
                if con_type in {"CHECK", "FOREIGN KEY", "NOT NULL"}:
                    if con_type == "CHECK":
                        remediation = (
                            "Add the constraint with NOT VALID first, then run "
                            "ALTER TABLE ... VALIDATE CONSTRAINT ... as a separate statement."
                        )
                        lock_level = "ACCESS EXCLUSIVE (validates existing rows while blocking)"
                    elif con_type == "NOT NULL":
                        remediation = (
                            "On PostgreSQL 18+, add the NOT NULL table constraint with NOT VALID, then "
                            "VALIDATE CONSTRAINT separately; on PostgreSQL 14-17, use a validated "
                            "CHECK (column IS NOT NULL) constraint before SET NOT NULL."
                        )
                        lock_level = "ACCESS EXCLUSIVE (validates existing rows while blocking)"
                    else:
                        remediation = (
                            "Add the foreign key with NOT VALID first, then run "
                            "ALTER TABLE ... VALIDATE CONSTRAINT ... as a separate statement."
                        )
                        lock_level = "SHARE ROW EXCLUSIVE (blocks writes; validates existing rows)"
                else:
                    remediation = (
                        "Build the index first with CREATE UNIQUE INDEX CONCURRENTLY, "
                        "then attach it with ALTER TABLE ... ADD CONSTRAINT ... USING INDEX. "
                        "NOT VALID is not supported for this constraint type."
                    )
                    lock_level = "ACCESS EXCLUSIVE (builds index while blocking)"
                findings.append(_finding("PG002", "CRITICAL", lock_level, line, statement, remediation))

            if ALTER_COLUMN_TYPE_RE.search(kw):
                findings.append(_finding(
                    "PG003", "CRITICAL", "ACCESS EXCLUSIVE (table rewrite / index rebuild review)",
                    line, statement, RULE_BY_ID["PG003"]["remediation"],
                ))

            for chunk in chunks:
                m_head = ADD_COLUMN_HEAD_RE.search(chunk)
                if not m_head:
                    continue
                tail = m_head.group(2)
                is_rewrite = False
                if VOLATILE_FUNCTION_RE.search(tail) and re.search(r"\bDEFAULT\b", tail, re.I):
                    is_rewrite = True
                if SERIAL_COLUMN_RE.search(chunk):
                    is_rewrite = True
                if STORED_GENERATED_RE.search(chunk):
                    is_rewrite = True
                if is_rewrite:
                    findings.append(_finding(
                        "PG007", "CRITICAL",
                        "ACCESS EXCLUSIVE (full table rewrite from volatile default / serial / stored generated column)",
                        line, statement, RULE_BY_ID["PG007"]["remediation"],
                    ))
                if (
                    re.search(r"\bNOT\s+NULL\b", tail, re.I)
                    and not re.search(r"\bDEFAULT\b", tail, re.I)
                    and not re.search(r"\bGENERATED\b", tail, re.I)
                ):
                    findings.append(_finding(
                        "PG012", "HIGH", "ACCESS EXCLUSIVE (fails on non-empty table without DEFAULT)",
                        line, statement, RULE_BY_ID["PG012"]["remediation"],
                    ))

            if BREAKING_ALTER_RE.search(kw):
                findings.append(_finding(
                    "PG008", "HIGH", "ACCESS EXCLUSIVE (breaking change for running app versions)",
                    line, statement, RULE_BY_ID["PG008"]["remediation"],
                ))

            m_set_nn = ALTER_COLUMN_SET_NOT_NULL_RE.search(kw)
            if m_set_nn:
                col = _norm_ident(m_set_nn.group(1))
                full, base = _table_keys(alter_table or "")
                proven = (full, col) in validated_proofs or (base, col) in validated_proofs
                if not proven:
                    findings.append(_finding(
                        "PG013", "HIGH", "ACCESS EXCLUSIVE (full table scan under lock unless CHECK proof exists)",
                        line, statement, RULE_BY_ID["PG013"]["remediation"],
                    ))

            if not lock_timeout_active:
                findings.append(_finding(
                    "PG005", "HIGH", "ACCESS EXCLUSIVE (lock-queue pile-up hazard)", line, statement,
                    "Set lock_timeout before DDL, e.g. SET lock_timeout = '2s' (and a matching "
                    "statement_timeout) so blocked DDL fails fast.",
                ))

    filtered: list[Finding] = []
    for f in findings:
        if f.rule_id in ignored:
            continue
        if f.rule_id in inline_suppressed.get(f.line, set()):
            continue
        filtered.append(f)
    filtered.sort(key=lambda f: (f.line, SEVERITY_ORDER.get(f.severity, 9), f.rule_id))
    return filtered


# ----------------------------- Reporting / CLI -----------------------------


def _load_config(config_path: Path | None) -> dict:
    if config_path is None:
        return {}
    if not config_path.is_file():
        raise ValueError(f"Config file not found: {config_path}")
    try:
        data = json.loads(config_path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"Could not read config {config_path}: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError("Config must be a JSON object")
    allowed = {"ignore", "fail_on", "assume_transaction"}
    unknown = set(data) - allowed
    if unknown:
        raise ValueError(f"Unknown config key(s): {', '.join(sorted(unknown))}")
    if "ignore" in data:
        if not isinstance(data["ignore"], list) or not all(isinstance(x, str) for x in data["ignore"]):
            raise ValueError("Config 'ignore' must be a list of rule IDs")
    if "fail_on" in data and data["fail_on"] not in {"critical", "high", "warn", "never"}:
        raise ValueError("Config 'fail_on' must be critical, high, warn, or never")
    if "assume_transaction" in data and not isinstance(data["assume_transaction"], bool):
        raise ValueError("Config 'assume_transaction' must be true or false")
    return data


def _parse_ignore(values: Iterable[str]) -> list[str]:
    rules: list[str] = []
    for value in values:
        for part in value.split(","):
            rule = part.strip().upper()
            if rule:
                rules.append(rule)
    unknown = [r for r in rules if r not in RULE_BY_ID]
    if unknown:
        raise ValueError(f"Unknown rule ID(s) in --ignore: {', '.join(unknown)}")
    return rules


def _discover_targets(inputs: list[str]) -> tuple[list[tuple[str, str]], bool]:
    if not inputs:
        raise ValueError("No SQL files or directories provided (use --list-rules to show rules)")
    targets: list[tuple[str, str]] = []
    seen: set[str] = set()
    multi_mode = len(inputs) > 1
    stdin_used = False

    for raw in inputs:
        if raw == "-":
            if stdin_used:
                raise ValueError("Stdin '-' can only be used once")
            stdin_used = True
            targets.append(("<stdin>", sys.stdin.read()))
            continue
        path = Path(raw)
        if not path.exists():
            raise ValueError(f"Path not found: {raw}")
        if path.is_dir():
            multi_mode = True
            files = sorted(
                p for p in path.rglob("*.sql")
                if p.is_file() and not any(part in SKIP_DIRS for part in p.relative_to(path).parts)
            )
            for file_path in files:
                resolved = str(file_path.resolve())
                if resolved in seen:
                    continue
                seen.add(resolved)
                targets.append((str(file_path), file_path.read_text(encoding="utf-8")))
        elif path.is_file():
            resolved = str(path.resolve())
            if resolved in seen:
                continue
            seen.add(resolved)
            targets.append((raw, path.read_text(encoding="utf-8")))
        else:
            raise ValueError(f"Unsupported path: {raw}")
    return targets, multi_mode


def _counts(findings: list[Finding]) -> dict[str, int]:
    counts = {"CRITICAL": 0, "HIGH": 0, "WARN": 0}
    for f in findings:
        counts[f.severity] = counts.get(f.severity, 0) + 1
    return counts


def _render_text(result: dict, multi: bool) -> str:
    lines: list[str] = []
    if multi:
        lines.append(f"File: {result['file']}")
    if not result["findings"]:
        lines.append(f"PASS: 0 findings in {result['file']}")
    for f in result["findings"]:
        lines.append(f"[{f['severity']}] {f['rule_id']} (line {f['line']}): {f['lock_level']}")
        lines.append(f"  {f['statement']}")
        lines.append(f"  -> {f['remediation']}")
    return "\n".join(lines)


def _gh_escape(text: str) -> str:
    return text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def _render_github(results: list[dict]) -> str:
    lines: list[str] = []
    for result in results:
        for f in result["findings"]:
            level = "error" if f["severity"] == "CRITICAL" else "warning"
            msg = _gh_escape(f"[{f['rule_id']}] {f['remediation']} Statement: {f['statement']}")
            lines.append(f"::{level} file={_gh_escape(result['file'])},line={f['line']}::{msg}")
        if not result["findings"]:
            lines.append(f"PASS: 0 findings in {result['file']}")
    return "\n".join(lines)


def _render_markdown(results: list[dict]) -> str:
    total = sum(r["count"] for r in results)
    crit = sum(1 for r in results for f in r["findings"] if f["severity"] == "CRITICAL")
    high = sum(1 for r in results for f in r["findings"] if f["severity"] == "HIGH")
    warn = sum(1 for r in results for f in r["findings"] if f["severity"] == "WARN")
    out = [
        "# PostgreSQL Migration Safety Report",
        "",
        f"- Files scanned: **{len(results)}**",
        f"- Findings: **{total}** ({crit} CRITICAL, {high} HIGH, {warn} WARN)",
        f"- Verdict: **{'BLOCKED' if crit else ('NEEDS REVIEW' if total else 'PASS')}**",
        "",
    ]
    for r in results:
        out.append(f"## {r['file']}")
        out.append("")
        if not r["findings"]:
            out.append("PASS: 0 findings.")
            out.append("")
            continue
        out.append("| Severity | Rule | Line | Hazard | Remediation |")
        out.append("| --- | --- | --- | --- | --- |")
        for f in r["findings"]:
            rem = f["remediation"].replace("|", "\\|")
            out.append(f"| {f['severity']} | {f['rule_id']} | {f['line']} | {f['lock_level']} | {rem} |")
        out.append("")
    return "\n".join(out).rstrip() + "\n"


def _render_sarif(results: list[dict]) -> str:
    level_map = {"CRITICAL": "error", "HIGH": "warning", "WARN": "note"}
    rules_sarif = [
        {
            "id": r["rule_id"],
            "name": r["title"],
            "shortDescription": {"text": r["title"]},
            "fullDescription": {"text": r["summary"]},
            "help": {"text": r["remediation"]},
            "defaultConfiguration": {"level": level_map.get(r["severity"], "warning")},
            "properties": {"severity": r["severity"]},
        }
        for r in RULE_CATALOG
    ]
    sarif_results = []
    for result in results:
        uri = result["file"].replace("\\", "/")
        for f in result["findings"]:
            sarif_results.append({
                "ruleId": f["rule_id"],
                "level": level_map.get(f["severity"], "warning"),
                "message": {"text": f"{f['rule_id']}: {RULE_BY_ID[f['rule_id']]['title']}. {f['remediation']}"},
                "locations": [{
                    "physicalLocation": {
                        "artifactLocation": {"uri": uri},
                        "region": {"startLine": max(1, f["line"])},
                    }
                }],
                "properties": {
                    "severity": f["severity"],
                    "lockLevel": f["lock_level"],
                    "statement": f["statement"],
                },
            })
    payload = {
        "$schema": "https://json.schemastore.org/sarif-2.1.0.json",
        "version": "2.1.0",
        "runs": [{
            "tool": {
                "driver": {
                    "name": "pg-migration-skill",
                    "version": VERSION,
                    "informationUri": PROJECT_URL,
                    "rules": rules_sarif,
                }
            },
            "results": sarif_results,
        }],
    }
    return json.dumps(payload, indent=2)


def _threshold_exit(findings: list[Finding], fail_on: str) -> int:
    if fail_on == "never":
        return 0
    threshold = FAIL_ON_ORDER[fail_on]
    for f in findings:
        if SEVERITY_ORDER.get(f.severity, 9) <= threshold:
            return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Analyze PostgreSQL migrations for lock hazards (read-only, local)."
    )
    parser.add_argument("paths", nargs="*", help="SQL file(s), directory(ies), or - for stdin")
    parser.add_argument(
        "--format",
        choices=["json", "text", "sarif", "github", "markdown"],
        default="json",
        help="Output format (default: json)",
    )
    parser.add_argument("--fail-on", choices=["critical", "high", "warn", "never"], default=None,
                        help="Exit 1 if any finding is at or above this severity (default: critical)")
    parser.add_argument("--ignore", action="append", default=[],
                        help="Comma-separated rule IDs to ignore (repeatable)")
    parser.add_argument("--assume-transaction", action="store_true",
                        help="Treat each file as wrapped in a transaction (flags CONCURRENTLY as PG006)")
    parser.add_argument("--config", type=Path, default=None, help="JSON config file")
    parser.add_argument("--list-rules", action="store_true", help="List all rules and exit")
    parser.add_argument("--version", action="version", version=f"pg-migration-skill {VERSION}")
    args = parser.parse_args()

    if args.list_rules:
        if args.format == "json":
            print(json.dumps({"version": VERSION, "rules": RULE_CATALOG}, indent=2))
        else:
            for rule in RULE_CATALOG:
                print(f"{rule['rule_id']} [{rule['severity']}] {rule['title']}: {rule['summary']}")
        return 0

    try:
        config = _load_config(args.config)
        cli_ignore = _parse_ignore(args.ignore)
        ignore_rules = sorted(set(_parse_ignore(config.get("ignore", []))) | set(cli_ignore))
        fail_on = args.fail_on or config.get("fail_on", "critical")
        assume_transaction = bool(args.assume_transaction or config.get("assume_transaction", False))
        targets, multi_mode = _discover_targets(args.paths)
    except ValueError as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2
    except (OSError, UnicodeDecodeError) as exc:
        print(json.dumps({"error": f"Could not read input: {exc}"}), file=sys.stderr)
        return 2

    results: list[dict] = []
    for display_path, sql in targets:
        findings = analyze_sql(
            sql,
            assume_transaction=assume_transaction,
            ignore_rules=ignore_rules,
        )
        results.append({
            "file": display_path,
            "count": len(findings),
            "findings": [asdict(f) for f in findings],
        })

    all_findings = [Finding(**f) for r in results for f in r["findings"]]
    counts = _counts(all_findings)

    if args.format == "json":
        if not multi_mode:
            payload = results[0] if results else {
                "file": args.paths[0] if args.paths else "", "count": 0, "findings": []
            }
            print(json.dumps(payload, indent=2))
        else:
            print(json.dumps({
                "files": results,
                "files_scanned": len(results),
                "total_findings": len(all_findings),
                "critical": counts["CRITICAL"],
                "high": counts["HIGH"],
                "warn": counts["WARN"],
                "safe": counts["CRITICAL"] == 0,
            }, indent=2))
    elif args.format == "text":
        if multi_mode:
            if not results:
                print("PASS: 0 SQL files found")
            for idx, result in enumerate(results):
                if idx:
                    print()
                print(_render_text(result, multi=True))
            if results:
                print(f"\nSummary: {len(results)} file(s), {len(all_findings)} finding(s) "
                      f"({counts['CRITICAL']} CRITICAL, {counts['HIGH']} HIGH, {counts['WARN']} WARN)")
        else:
            print(_render_text(results[0], multi=False) if results else "PASS: 0 SQL files found")
    elif args.format == "github":
        output = _render_github(results)
        if output:
            print(output)
    elif args.format == "markdown":
        print(_render_markdown(results), end="")
    elif args.format == "sarif":
        print(_render_sarif(results))

    return _threshold_exit(all_findings, fail_on)


if __name__ == "__main__":
    sys.exit(main())
