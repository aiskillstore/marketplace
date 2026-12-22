#!/usr/bin/env python3
"""Deterministic safe-rewrite helper for pg-migration-skill (stdlib only).

Applies the mechanical zero-downtime transformations:
  - CREATE INDEX -> CREATE INDEX CONCURRENTLY
  - DROP INDEX -> DROP INDEX CONCURRENTLY
  - ADD CONSTRAINT CHECK / FOREIGN KEY -> append NOT VALID
  - prepend SET lock_timeout = '2s'; when ALTER TABLE is present

Manual review remains for rewrites, breaking changes, transactions, and
destructive statements. Never edits a file unless --write is passed.
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
from dataclasses import asdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from analyze_migration import (  # noqa: E402
    ADD_CONSTRAINT_RE,
    ALTER_TABLE_RE,
    CREATE_INDEX_RE,
    DROP_INDEX_RE,
    VERSION,
    _load_config,
    _mask_literals,
    _normalize,
    _parse_ignore,
    analyze_sql,
    clean_sql,
    split_statements,
)


def _split_raw_chunks(text: str) -> list[tuple[str, str]]:
    """Split a statement on top-level commas, keeping separators."""
    parts: list[tuple[str, str]] = []
    n = len(text)
    depth = 0
    start = 0
    i = 0
    while i < n:
        c = text[i]
        if c == "-" and i + 1 < n and text[i + 1] == "-":
            j = text.find("\n", i)
            i = n if j == -1 else j + 1
            continue
        if c == "/" and i + 1 < n and text[i + 1] == "*":
            depth_comment = 1
            j = i + 2
            while j < n and depth_comment:
                if text.startswith("/*", j):
                    depth_comment += 1
                    j += 2
                elif text.startswith("*/", j):
                    depth_comment -= 1
                    j += 2
                else:
                    j += 1
            i = j
            continue
        if c == "'":
            j = i + 1
            while j < n:
                if text[j] == "\\" and j + 1 < n:
                    j += 2
                    continue
                if text[j] == "'":
                    if j + 1 < n and text[j + 1] == "'":
                        j += 2
                        continue
                    j += 1
                    break
                j += 1
            i = j
            continue
        if c == '"':
            j = i + 1
            while j < n:
                if text[j] == '"':
                    if j + 1 < n and text[j + 1] == '"':
                        j += 2
                        continue
                    j += 1
                    break
                j += 1
            i = j
            continue
        if c == "(":
            depth += 1
        elif c == ")":
            depth = max(0, depth - 1)
        elif c == "," and depth == 0:
            parts.append((text[start:i], ","))
            start = i + 1
        i += 1
    parts.append((text[start:n], ""))
    return parts


def _transform_alter_statement(raw_stmt: str) -> tuple[str, list[dict[str, object]]]:
    fixes: list[dict[str, object]] = []
    chunks = _split_raw_chunks(raw_stmt)
    rebuilt: list[str] = []
    for chunk, sep in chunks:
        kw = _normalize(_mask_literals(clean_sql(chunk)))
        m = ADD_CONSTRAINT_RE.search(kw)
        changed = False
        if m:
            con_type = _normalize(m.group(1)).upper()
            tail = kw[m.end():]
            if con_type in {"CHECK", "FOREIGN KEY"} and not re.search(r"\bNOT\s+VALID\b", tail, re.I):
                stripped = chunk.rstrip()
                trailing = chunk[len(stripped):]
                chunk = stripped + " NOT VALID" + trailing
                fixes.append({
                    "rule_id": "PG002",
                    "action": f"Appended NOT VALID to {con_type} constraint.",
                })
                changed = True
        rebuilt.append(chunk + sep)
    return ("".join(rebuilt), fixes) if fixes else (raw_stmt, [])


def _transform_statement(raw_stmt: str) -> tuple[str, list[dict[str, object]]]:
    kw = _normalize(_mask_literals(clean_sql(raw_stmt)))
    if CREATE_INDEX_RE.search(kw):
        new_stmt, count = re.subn(
            r"(\bCREATE\s+(?:UNIQUE\s+)?INDEX)\s+(?!CONCURRENTLY\b)",
            r"\1 CONCURRENTLY ",
            raw_stmt,
            count=1,
            flags=re.I,
        )
        if count:
            return new_stmt, [{
                "rule_id": "PG001",
                "action": "Inserted CONCURRENTLY into CREATE INDEX (run outside a transaction block).",
            }]
    if DROP_INDEX_RE.search(kw):
        new_stmt, count = re.subn(
            r"(\bDROP\s+INDEX)\s+(?!CONCURRENTLY\b)",
            r"\1 CONCURRENTLY ",
            raw_stmt,
            count=1,
            flags=re.I,
        )
        if count:
            return new_stmt, [{
                "rule_id": "PG004",
                "action": "Inserted CONCURRENTLY into DROP INDEX (run outside a transaction block).",
            }]
    if ALTER_TABLE_RE.match(kw):
        return _transform_alter_statement(raw_stmt)
    return raw_stmt, []


def rewrite_sql(
    sql: str,
    assume_transaction: bool = False,
    ignore_rules=None,
) -> dict[str, object]:
    """Return a deterministic rewrite result without touching the filesystem."""
    original_findings = analyze_sql(
        sql, assume_transaction=assume_transaction, ignore_rules=ignore_rules
    )
    cleaned = clean_sql(sql)
    edits: list[tuple[int, int, str, int, list[dict[str, object]]]] = []

    for start, end in split_statements(cleaned):
        raw_clean = cleaned[start:end]
        if not raw_clean.strip():
            continue
        leading = len(raw_clean) - len(raw_clean.lstrip())
        pos = start + leading
        stmt_clean = raw_clean.strip()
        stmt_end = pos + len(stmt_clean)
        raw_stmt = sql[pos:stmt_end]
        line = sql.count("\n", 0, pos) + 1
        new_stmt, fixes = _transform_statement(raw_stmt)
        if new_stmt != raw_stmt:
            edits.append((pos, stmt_end, new_stmt, line, fixes))

    rewritten = sql
    applied: list[dict[str, object]] = []
    for pos, stmt_end, new_stmt, line, fixes in sorted(edits, key=lambda e: e[0], reverse=True):
        rewritten = rewritten[:pos] + new_stmt + rewritten[stmt_end:]
        for fix in fixes:
            applied.append({"line": line, **fix})
    applied.sort(key=lambda x: (int(x.get("line", 0)), str(x.get("rule_id", ""))))

    cleaned_after = clean_sql(rewritten)
    masked_after = _mask_literals(cleaned_after)
    has_alter = bool(re.search(r"\bALTER\s+TABLE\b", masked_after, re.I))
    has_lock_timeout = bool(
        re.search(r"\bSET\s+(?:(?:LOCAL|SESSION)\s+)?lock_timeout\b", masked_after, re.I)
    )
    if has_alter and not has_lock_timeout:
        rewritten = "SET lock_timeout = '2s';\n\n" + rewritten
        applied.insert(0, {
            "line": 1,
            "rule_id": "PG005",
            "action": "Prepended SET lock_timeout = '2s'; before DDL.",
        })

    remaining = analyze_sql(
        rewritten, assume_transaction=assume_transaction, ignore_rules=ignore_rules
    )
    remaining_dicts = [asdict(f) for f in remaining]
    changed = rewritten != sql
    return {
        "changed": changed,
        "applied_fixes": applied,
        "original_finding_count": len(original_findings),
        "remaining_count": len(remaining),
        "remaining_findings": remaining_dicts,
        "safe": not any(f.severity == "CRITICAL" for f in remaining),
        "rewritten_sql": rewritten,
    }


def _unified_diff(original: str, rewritten: str, label: str) -> str:
    if original == rewritten:
        return ""
    a = original.splitlines(keepends=True)
    b = rewritten.splitlines(keepends=True)
    if a and not a[-1].endswith("\n"):
        a[-1] += "\n"
    if b and not b[-1].endswith("\n"):
        b[-1] += "\n"
    return "".join(difflib.unified_diff(a, b, fromfile=f"a/{label}", tofile=f"b/{label}"))


def _render_text(result: dict, label: str, diff: str) -> str:
    lines: list[str] = []
    if not result["changed"]:
        lines.append("No automatic changes needed.")
    else:
        lines.append(f"Applied {len(result['applied_fixes'])} automatic fix(es):")
        for fix in result["applied_fixes"]:
            lines.append(f"  - line {fix['line']} [{fix['rule_id']}] {fix['action']}")
    if diff:
        lines.append("")
        lines.append(diff.rstrip())
    if result["remaining_findings"]:
        lines.append("")
        lines.append(f"Manual review remaining ({result['remaining_count']}):")
        for f in result["remaining_findings"]:
            lines.append(f"  - [{f['severity']}] {f['rule_id']} (line {f['line']}): {f['remediation']}")
    elif result["changed"]:
        lines.append("")
        lines.append("PASS: no findings remain after the rewrite.")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Deterministically rewrite safe-to-fix PostgreSQL migration hazards (read-only by default)."
    )
    parser.add_argument("file", help="SQL migration file, or - to read from stdin")
    parser.add_argument("--format", choices=["json", "text", "diff"], default="json")
    parser.add_argument("--write", action="store_true", help="Overwrite the input file with the rewritten SQL")
    parser.add_argument("--assume-transaction", action="store_true")
    parser.add_argument("--ignore", action="append", default=[])
    parser.add_argument("--config", type=Path, default=None)
    parser.add_argument("--version", action="version", version=f"pg-migration-skill {VERSION}")
    args = parser.parse_args()

    try:
        config = _load_config(args.config)
        ignore_rules = sorted(
            set(_parse_ignore(config.get("ignore", []))) | set(_parse_ignore(args.ignore))
        )
        assume_transaction = bool(args.assume_transaction or config.get("assume_transaction", False))
        if args.file == "-":
            if args.write:
                raise ValueError("--write cannot be used with stdin")
            sql = sys.stdin.buffer.read().decode("utf-8-sig")
            label = "<stdin>"
        else:
            path = Path(args.file)
            if not path.is_file():
                raise ValueError(f"File not found: {args.file}")
            sql = path.read_text(encoding="utf-8-sig")
            label = args.file
    except ValueError as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2
    except (OSError, UnicodeDecodeError) as exc:
        print(json.dumps({"error": f"Could not read input: {exc}"}), file=sys.stderr)
        return 2

    result = rewrite_sql(sql, assume_transaction=assume_transaction, ignore_rules=ignore_rules)
    diff = _unified_diff(sql, str(result["rewritten_sql"]), label)
    written = False
    if args.write:
        try:
            Path(args.file).write_text(str(result["rewritten_sql"]), encoding="utf-8", newline="\n")
            written = True
        except OSError as exc:
            print(json.dumps({"error": f"Could not write {args.file}: {exc}"}), file=sys.stderr)
            return 2

    payload = {
        "file": label,
        "changed": result["changed"],
        "written": written,
        "applied_fixes": result["applied_fixes"],
        "original_finding_count": result["original_finding_count"],
        "remaining_count": result["remaining_count"],
        "remaining_findings": result["remaining_findings"],
        "safe": result["safe"],
        "rewritten_sql": result["rewritten_sql"],
        "unified_diff": diff,
    }

    if args.format == "json":
        print(json.dumps(payload, indent=2))
    elif args.format == "diff":
        if diff:
            print(diff, end="" if diff.endswith("\n") else "\n")
    else:
        print(_render_text(result, label, diff))

    return 0 if result["safe"] else 1


if __name__ == "__main__":
    sys.exit(main())
