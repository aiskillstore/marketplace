#!/usr/bin/env python3
"""Safe, local-first PostgreSQL migration runner for pg-migration-skill.

Uses the local psql client, PostgreSQL advisory locks, SHA-256 checksums and a
per-file transaction policy. No Python database driver is required.

Commands:
  status   Show applied, pending, drifted, and missing migration files.
  verify   Check checksum drift without changing the database.
  up       Apply pending migrations under an advisory lock (supports --dry-run).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable
from urllib.parse import unquote, urlsplit, urlunsplit

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from analyze_migration import (  # noqa: E402
    SKIP_DIRS,
    VERSION,
    _mask_literals,
    clean_sql,
)

LEDGER_TABLE = "pg_migration_skill_migrations"
LOCK_NAME = "pg_migration_skill"
LOCAL_HOSTS = {"", "localhost", "127.0.0.1", "::1"}


@dataclass(frozen=True)
class MigrationFile:
    filename: str
    path: Path
    checksum: str
    sql: str


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def is_local_database_url(database_url: str) -> bool:
    try:
        parts = urlsplit(database_url)
    except ValueError:
        return False
    if parts.scheme not in {"postgres", "postgresql"}:
        return False
    host = (parts.hostname or "").lower()
    return host in LOCAL_HOSTS


def discover_migrations(directory: Path) -> list[MigrationFile]:
    if not directory.is_dir():
        raise ValueError(f"Migrations directory not found: {directory}")
    files = []
    for path in sorted(directory.rglob("*.sql")):
        if not path.is_file():
            continue
        rel_parts = path.relative_to(directory).parts
        if any(part in SKIP_DIRS for part in rel_parts):
            continue
        rel = path.relative_to(directory).as_posix()
        files.append(MigrationFile(rel, path, sha256_file(path), path.read_text(encoding="utf-8-sig")))
    files.sort(key=lambda item: item.filename)
    return files


def _code(sql: str) -> str:
    return _mask_literals(clean_sql(sql))


def manages_transaction(sql: str) -> bool:
    code = _code(sql)
    return bool(re.search(r"\b(?:BEGIN|COMMIT|ROLLBACK)\b", code, re.I))


def uses_concurrently(sql: str) -> bool:
    return bool(re.search(r"\bCONCURRENTLY\b", _code(sql), re.I))


def transaction_policy(sql: str, policy: str) -> str:
    """Return 'transaction', 'no-transaction', or 'self-managed'."""
    if policy == "never":
        return "no-transaction"
    if policy == "always":
        if uses_concurrently(sql):
            raise ValueError(
                "--tx always cannot wrap a migration containing CONCURRENTLY; "
                "use --tx auto or --tx never"
            )
        return "transaction"
    # auto
    if manages_transaction(sql):
        return "self-managed"
    if uses_concurrently(sql):
        return "no-transaction"
    return "transaction"


def _sql_literal(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def _include_path(path: Path) -> str:
    posix = path.resolve().as_posix()
    return "\\i '" + posix.replace("'", "\\'") + "'"


def parse_applied_output(output: str) -> dict[str, str]:
    applied: dict[str, str] = {}
    for line in output.splitlines():
        line = line.strip()
        if not line:
            continue
        if "|" not in line:
            continue
        name, checksum = line.split("|", 1)
        applied[name.strip()] = checksum.strip()
    return applied


def build_status(
    files: Iterable[MigrationFile], applied: dict[str, str]
) -> list[dict[str, object]]:
    files = list(files)
    by_name = {f.filename: f for f in files}
    rows: list[dict[str, object]] = []
    for f in files:
        if f.filename not in applied:
            state = "pending"
        elif applied[f.filename] == f.checksum:
            state = "applied"
        else:
            state = "drift"
        rows.append({
            "filename": f.filename,
            "state": state,
            "local_checksum": f.checksum,
            "applied_checksum": applied.get(f.filename),
        })
    for name in sorted(set(applied) - set(by_name)):
        rows.append({
            "filename": name,
            "state": "missing",
            "local_checksum": None,
            "applied_checksum": applied[name],
        })
    rows.sort(key=lambda row: str(row["filename"]))
    return rows


def has_drift(rows: Iterable[dict[str, object]]) -> bool:
    return any(row["state"] in {"drift", "missing"} for row in rows)


def _psql_connection(database_url: str) -> tuple[str, str | None]:
    """Return a password-less conninfo URL for argv plus the decoded password (if any)."""
    parts = urlsplit(database_url)
    if parts.scheme not in {"postgres", "postgresql"}:
        raise ValueError("Database URL must start with postgres:// or postgresql://")
    password = unquote(parts.password) if parts.password is not None else None
    netloc = parts.netloc
    if "@" in netloc:
        userinfo, hostinfo = netloc.rsplit("@", 1)
        user = userinfo.split(":", 1)[0]
        netloc = (user + "@" + hostinfo) if user else hostinfo
    conninfo = urlunsplit((parts.scheme, netloc, parts.path, parts.query, ""))
    return conninfo, password


def _psql(psql: str, database_url: str, script: str, tuples: bool = False) -> subprocess.CompletedProcess[str]:
    conninfo, password = _psql_connection(database_url)
    args = [psql, conninfo, "-X", "-q", "-v", "ON_ERROR_STOP=1"]
    if tuples:
        args += ["-A", "-t"]
    env = dict(os.environ)
    if password is not None:
        env["PGPASSWORD"] = password
    return subprocess.run(
        args, input=script, text=True, encoding="utf-8", errors="replace", capture_output=True, env=env
    )


def fetch_applied(psql: str, database_url: str) -> dict[str, str]:
    script = f"SELECT filename || '|' || checksum FROM {LEDGER_TABLE} ORDER BY filename;\n"
    proc = _psql(psql, database_url, script, tuples=True)
    if proc.returncode == 0:
        return parse_applied_output(proc.stdout)
    message = (proc.stderr or "").lower()
    if "does not exist" in message or "undefined_table" in message:
        return {}
    raise RuntimeError((proc.stderr or proc.stdout or "psql failed").strip())


def build_apply_script(
    pending: list[tuple[MigrationFile, str]], applied: dict[str, str]
) -> str:
    """Build one psql script that holds the advisory lock for the whole run."""
    lines = [
        "SET client_min_messages TO warning;",
        f"DO $pgms$ BEGIN PERFORM pg_advisory_lock(hashtext('{LOCK_NAME}')); END $pgms$;",
        f"""CREATE TABLE IF NOT EXISTS {LEDGER_TABLE} (
  filename TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);""",
    ]
    # Re-check applied checksums after the lock is held.
    for name, checksum in sorted(applied.items()):
        lines.append(
            "DO $pgms$ BEGIN "
            f"IF EXISTS (SELECT 1 FROM {LEDGER_TABLE} WHERE filename = {_sql_literal(name)} "
            f"AND checksum <> {_sql_literal(checksum)}) THEN "
            f"RAISE EXCEPTION 'pg-migration-skill: drift detected for {name.replace(chr(39), chr(39)*2)}'; "
            "END IF; END $pgms$;"
        )
    for migration, mode in pending:
        if mode == "transaction":
            lines.append("BEGIN;")
        lines.append(_include_path(migration.path))
        lines.append(
            f"INSERT INTO {LEDGER_TABLE} (filename, checksum) VALUES "
            f"({_sql_literal(migration.filename)}, {_sql_literal(migration.checksum)}) "
            "ON CONFLICT (filename) DO UPDATE SET checksum = EXCLUDED.checksum, applied_at = now();"
        )
        if mode == "transaction":
            lines.append("COMMIT;")
    lines.append(f"DO $pgms$ BEGIN PERFORM pg_advisory_unlock(hashtext('{LOCK_NAME}')); END $pgms$;")
    return "\n".join(lines) + "\n"


def _emit(args: argparse.Namespace, payload: dict[str, object], text_lines: list[str]) -> None:
    if args.json:
        print(json.dumps(payload, indent=2))
    else:
        for line in text_lines:
            print(line)


def _validate_common(args: argparse.Namespace) -> tuple[str, str]:
    database_url = args.database or os.environ.get("DATABASE_URL", "")
    if not database_url:
        raise ValueError("Provide --database or set DATABASE_URL")
    if not database_url.startswith(("postgres://", "postgresql://")):
        raise ValueError("Database URL must start with postgres:// or postgresql://")
    if not args.allow_remote and not is_local_database_url(database_url):
        raise ValueError(
            "Refusing a non-local database URL without --allow-remote (safety guard)"
        )
    psql = shutil.which(args.psql) if os.path.sep not in args.psql and "/" not in args.psql else args.psql
    if not psql or not Path(psql).exists():
        raise ValueError(f"psql client not found: {args.psql}")
    return database_url, psql


def _status_payload(rows: list[dict[str, object]]) -> dict[str, object]:
    counts = {"applied": 0, "pending": 0, "drift": 0, "missing": 0}
    for row in rows:
        counts[str(row["state"])] += 1
    return {"files": rows, "summary": counts, "drift": has_drift(rows)}


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Safe local-first PostgreSQL migration runner (advisory lock + checksum drift + transaction policy)."
    )
    parser.add_argument("command", choices=["status", "verify", "up"])
    parser.add_argument("--dir", type=Path, default=Path("migrations"), help="Migrations directory (default: migrations)")
    parser.add_argument("--database", "--db", dest="database", default=None, help="PostgreSQL URL (or set DATABASE_URL)")
    parser.add_argument("--tx", choices=["auto", "always", "never"], default="auto",
                        help="Transaction policy: auto detects CONCURRENTLY (default), always, never")
    parser.add_argument("--dry-run", action="store_true", help="For 'up': print the plan without applying")
    parser.add_argument("--allow-remote", action="store_true", help="Allow a non-local database host")
    parser.add_argument("--psql", default="psql", help="Path to psql client (default: psql)")
    parser.add_argument("--json", action="store_true", help="Machine-readable JSON output")
    parser.add_argument("--version", action="version", version=f"pg-migration-skill {VERSION}")
    args = parser.parse_args()

    try:
        database_url, psql = _validate_common(args)
        files = discover_migrations(args.dir)
        applied = fetch_applied(psql, database_url)
        rows = build_status(files, applied)
    except (ValueError, RuntimeError) as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2

    if args.command in {"status", "verify"}:
        drift = has_drift(rows)
        payload = _status_payload(rows)
        lines = []
        for row in rows:
            state = str(row["state"]).upper() if row["state"] in {"drift", "missing"} else str(row["state"])
            lines.append(f"[{state}] {row['filename']}")
        summary = payload["summary"]
        lines.append(
            f"Summary: {summary['applied']} applied, {summary['pending']} pending, "
            f"{summary['drift']} drift, {summary['missing']} missing"
        )
        if args.command == "verify":
            payload["ok"] = not drift
            lines.append("PASS: no checksum drift detected." if not drift else "FAIL: checksum drift or missing migrations detected.")
        _emit(args, payload, lines)
        if args.command == "verify" and drift:
            return 1
        return 0

    # up
    rows_by_name = {str(r["filename"]): r for r in rows}
    if has_drift(rows):
        drift_rows = [r for r in rows if r["state"] in {"drift", "missing"}]
        print("ERROR: checksum drift detected; refusing to apply migrations.", file=sys.stderr)
        for row in drift_rows:
            print(f"  [{str(row['state']).upper()}] {row['filename']}", file=sys.stderr)
        return 1

    pending: list[tuple[MigrationFile, str]] = []
    try:
        for f in files:
            if rows_by_name.get(f.filename, {}).get("state") == "pending":
                pending.append((f, transaction_policy(f.sql, args.tx)))
    except ValueError as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2

    plan = [{"filename": f.filename, "checksum": f.checksum, "mode": mode} for f, mode in pending]
    if args.dry_run:
        payload = {"dry_run": True, "pending": plan, "count": len(plan)}
        lines = ["Dry run: no changes applied."] + [f"  [{mode}] {f.filename}" for f, mode in pending]
        if not pending:
            lines = ["Up to date: no pending migrations."]
        _emit(args, payload, lines)
        return 0

    if not pending:
        _emit(args, {"applied": [], "count": 0}, ["Up to date: no pending migrations."])
        return 0

    script = build_apply_script(pending, applied)
    proc = _psql(psql, database_url, script)
    if proc.returncode != 0:
        print("ERROR: migration run failed. psql output follows:", file=sys.stderr)
        if proc.stdout:
            print(proc.stdout, file=sys.stderr)
        if proc.stderr:
            print(proc.stderr, file=sys.stderr)
        return 1

    applied_now = [{"filename": f.filename, "mode": mode} for f, mode in pending]
    payload = {"applied": applied_now, "count": len(applied_now)}
    lines = [f"Applied {len(applied_now)} migration(s) under advisory lock '{LOCK_NAME}':"]
    lines += [f"  [{mode}] {f.filename}" for f, mode in pending]
    _emit(args, payload, lines)
    return 0


if __name__ == "__main__":
    sys.exit(main())
