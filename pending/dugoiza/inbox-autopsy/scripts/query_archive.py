"""Read-only queries over a local Inbox Autopsy archive."""

from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path
import re
import sqlite3
import statistics
import sys

if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.sanitize import wrap_untrusted_email


def _row_to_safe_item(r: sqlite3.Row, include_framed_body: bool = False, body_limit: int = 4000) -> dict[str, object]:
    body_text = str(r["clean_body"])
    cols = set(r.keys())
    item: dict[str, object] = {
        "msg_key": str(r["msg_key"]),
        "rfc_msg_id": str(r["rfc_msg_id"] or "") if "rfc_msg_id" in cols else "",
        "in_reply_to": str(r["in_reply_to"] or "") if "in_reply_to" in cols else "",
        "gmail_id": str(r["gmail_id"] or "") if "gmail_id" in cols else "",
        "thread_id": str(r["thread_id"]),
        "date_utc": str(r["date_utc"]),
        "year": int(r["year"]),
        "local_hour": int(r["local_hour"]),
        "from_name": str(r["from_name"] or ""),
        "from_email": str(r["from_email"]),
        "from_domain": str(r["from_domain"]),
        "to_emails": json.loads(r["to_emails_json"]),
        "is_from_me": bool(r["is_from_me"]),
        "mail_class": str(r["mail_class"]),
        "unsubscribe_target": str(r["unsubscribe_target"] or "") if "unsubscribe_target" in cols else "",
        "subject": str(r["subject"]),
        "snippet": str(r["snippet"]),
        "amounts": json.loads(r["amounts_json"]),
        "attachments": json.loads(r["attachments_json"]),
        "injection_flags": json.loads(r["injection_flags_json"]),
        "gmail_link": str(r["gmail_link"]),
    }
    if include_framed_body:
        item["framed_untrusted_body"] = wrap_untrusted_email(
            str(r["msg_key"]),
            str(r["date_utc"]),
            f"{r['from_name']} <{r['from_email']}>".strip(),
            str(r["subject"]),
            body_text[:body_limit],
        )
        item["body_truncated"] = len(body_text) > body_limit or len(body_text) >= 12000
    return item


_FTS_OP_WORDS = frozenset({"AND", "OR", "NOT", "NEAR"})
_RU_TAIL_VOWELS = frozenset("аяоеыиуюёмьй")


def normalize_fts5_query(raw_query: str) -> str:
    """Expand bare words (especially inflected Russian nouns/adjectives) into safe FTS5 prefix terms."""
    q = raw_query.strip()
    if not q or '"' in q or "*" in q or ":" in q:
        return q
    tokens = re.findall(r"[A-Za-zА-Яа-яЁё0-9]+", q)
    if not tokens:
        return q
    out: list[str] = []
    for tok in tokens:
        if tok.upper() in _FTS_OP_WORDS:
            out.append(tok.upper())
            continue
        stem = tok
        # Strip trailing Russian case inflection on >=5-char Cyrillic words so 'Мюнхене' / 'Мюнхен' match 'Мюнхена'
        if len(stem) >= 5 and re.search(r"[А-Яа-яЁё]", stem):
            while len(stem) >= 5 and stem[-1].lower() in _RU_TAIL_VOWELS:
                stem = stem[:-1]
        if len(stem) >= 3:
            out.append(f'"{stem}"*')
        else:
            out.append(f'"{stem}"')
    return " ".join(out)


def query_fts(conn: sqlite3.Connection, fts_query: str, limit: int = 15, exclude_bulk: bool = False) -> dict[str, object]:
    effective_q = normalize_fts5_query(fts_query)
    sql = """
        SELECT m.*, bm25(messages_fts, 0.0, 3.0, 1.5, 2.0, 2.0, 1.0) AS rank_score
        FROM messages_fts
        JOIN messages m ON m.msg_key = messages_fts.msg_key
        WHERE messages_fts MATCH ?
    """
    params: list[object] = [effective_q]
    if exclude_bulk:
        sql += " AND m.mail_class NOT IN ('bulk_noise','draft','spam','trash')"
    sql += " ORDER BY rank_score ASC, m.timestamp DESC LIMIT ?"
    params.append(max(1, min(100, limit)))

    try:
        rows = conn.execute(sql, params).fetchall()
    except sqlite3.OperationalError:
        # Fallback if caller supplied raw punctuation (e.g. email address or currency symbol)
        escaped = '"' + fts_query.replace('"', '""') + '"'
        params[0] = escaped
        rows = conn.execute(sql, params).fetchall()

    return {
        "mode": "fts5_bm25_search",
        "query": fts_query,
        "normalized_fts_query": effective_q,
        "count": len(rows),
        "results": [_row_to_safe_item(r, include_framed_body=True) for r in rows],
    }


def query_thread(conn: sqlite3.Connection, thread_id: str) -> dict[str, object]:
    rows = conn.execute(
        "SELECT * FROM messages WHERE thread_id = ? ORDER BY timestamp ASC",
        (thread_id,),
    ).fetchall()
    return {
        "mode": "thread_reconstruction",
        "thread_id": thread_id,
        "message_count": len(rows),
        "messages": [_row_to_safe_item(r, include_framed_body=True) for r in rows],
    }


def query_contact(conn: sqlite3.Connection, target: str, limit: int = 25) -> dict[str, object]:
    needle = target.strip().lower().lstrip("@")
    like_pat = f"%{needle}%"
    rows = conn.execute(
        """
        SELECT * FROM messages
        WHERE lower(from_email) LIKE ?
           OR lower(from_domain) = ?
           OR lower(from_name) LIKE ?
           OR lower(to_emails_json) LIKE ?
        ORDER BY timestamp ASC
        """,
        (like_pat, needle, like_pat, like_pat),
    ).fetchall()

    sent_n = sum(1 for r in rows if bool(r["is_from_me"]))
    recv_n = len(rows) - sent_n

    # Compute median reply latency in threads involving this contact
    tids = sorted({str(r["thread_id"]) for r in rows})
    latencies_min: list[float] = []
    for tid in tids:
        t_rows = conn.execute(
            "SELECT timestamp, is_from_me, mail_class FROM messages WHERE thread_id = ? ORDER BY timestamp ASC",
            (tid,),
        ).fetchall()
        for idx in range(1, len(t_rows)):
            prev_r, cur_r = t_rows[idx - 1], t_rows[idx]
            if not bool(prev_r["is_from_me"]) and bool(cur_r["is_from_me"]):
                delta_m = (int(cur_r["timestamp"]) - int(prev_r["timestamp"])) / 60.0
                if 0 < delta_m <= 14 * 1440:
                    latencies_min.append(delta_m)

    sliced = rows[-limit:] if limit > 0 else rows
    return {
        "mode": "contact_dossier",
        "target": target,
        "total_messages": len(rows),
        "sent_by_owner": sent_n,
        "received_by_owner": recv_n,
        "first_date_utc": str(rows[0]["date_utc"]) if rows else "",
        "last_date_utc": str(rows[-1]["date_utc"]) if rows else "",
        "median_owner_reply_minutes": round(statistics.median(latencies_min), 1) if latencies_min else None,
        "messages": [_row_to_safe_item(r, include_framed_body=True) for r in sliced],
    }


def query_year(conn: sqlite3.Connection, year: int, exclude_bulk: bool = True, limit: int = 40) -> dict[str, object]:
    sql = "SELECT * FROM messages WHERE year = ?"
    params: list[object] = [year]
    if exclude_bulk:
        sql += " AND mail_class NOT IN ('bulk_noise','draft','spam','trash')"
    sql += " ORDER BY timestamp ASC LIMIT ?"
    params.append(max(1, min(200, limit)))
    rows = conn.execute(sql, params).fetchall()
    return {
        "mode": "year_stratum",
        "year": year,
        "exclude_bulk": exclude_bulk,
        "count": len(rows),
        "messages": [_row_to_safe_item(r, include_framed_body=False) for r in rows],
    }


def query_stats(conn: sqlite3.Connection) -> dict[str, object]:
    meta_rows = conn.execute("SELECT key, value FROM meta").fetchall()
    meta = {str(r["key"]): str(r["value"]) for r in meta_rows}
    yearly = conn.execute(
        """
        SELECT year,
               COUNT(*) AS total,
               SUM(CASE WHEN mail_class = 'human' THEN 1 ELSE 0 END) AS human_cnt,
               SUM(CASE WHEN mail_class = 'transactional' THEN 1 ELSE 0 END) AS tx_cnt,
               SUM(CASE WHEN mail_class = 'bulk_noise' THEN 1 ELSE 0 END) AS bulk_cnt
        FROM messages
        WHERE date_utc <> ''
        GROUP BY year
        ORDER BY year ASC
        """
    ).fetchall()
    return {
        "mode": "archive_stratigraphy_stats",
        "coverage": json.loads(meta["coverage"]) if meta.get("coverage") else None,
        "undated": conn.execute("SELECT COUNT(*) FROM messages WHERE date_utc = ''").fetchone()[0],
        "meta": meta,
        "strata_by_year": [
            {
                "year": int(r["year"]),
                "total": int(r["total"]),
                "human": int(r["human_cnt"]),
                "transactional": int(r["tx_cnt"]),
                "bulk_noise": int(r["bulk_cnt"]),
            }
            for r in yearly
        ],
    }


def query_unsubscribe_plan(conn: sqlite3.Connection, limit: int = 50) -> dict[str, object]:
    rows = conn.execute(
        """
        SELECT from_domain,
               MAX(from_name) AS sender_name,
               COUNT(*) AS msg_count,
               MIN(NULLIF(year, 0)) AS first_year,
               MAX(NULLIF(year, 0)) AS last_year,
               MAX(unsubscribe_target) AS unsub_target
        FROM messages
        WHERE mail_class = 'bulk_noise'
        GROUP BY from_domain
        ORDER BY msg_count DESC
        LIMIT ?
        """,
        (max(1, min(200, limit)),),
    ).fetchall()
    return {
        "mode": "unsubscribe_plan",
        "domain_count": len(rows),
        "domains": [
            {
                "from_domain": str(r["from_domain"]),
                "sender_name": str(r["sender_name"] or ""),
                "message_count": int(r["msg_count"]),
                "first_year": r["first_year"],
                "last_year": r["last_year"],
                "unsubscribe_target": str(r["unsub_target"] or ""),
            }
            for r in rows
        ],
    }


def query_findings_brief(db_path: Path, vein: str | None = None, limit: int = 40) -> dict[str, object]:
    brief_file = db_path.parent / "agent_brief.json"
    if brief_file.exists():
        brief = json.loads(brief_file.read_text(encoding="utf-8"))
    else:
        from scripts.detectives import build_compact_agent_brief, run_all_detectives

        brief = build_compact_agent_brief(run_all_detectives(db_path))
    all_f = list(brief.get("findings", []))
    if vein and vein != "all":
        all_f = [f for f in all_f if f.get("vein") == vein]
    return {
        "mode": "findings_brief",
        "vein_filter": vein or "all",
        "totals": brief.get("totals", {}),
        "causal_chains": brief.get("causal_chains", []),
        "count": len(all_f[:limit]),
        "findings": all_f[:limit],
    }


def selection_keys(raw: str) -> list[str]:
    if len(raw) > 64 * 17 - 1 or not re.fullmatch(r"[0-9a-fA-F]{16}(?:,[0-9a-fA-F]{16}){0,63}", raw):
        raise ValueError("--selection expects 1 to 64 comma-separated 16-digit hex keys")
    keys = raw.lower().split(",")
    if len(set(keys)) != len(keys):
        raise ValueError("--selection contains duplicate keys")
    return keys


def query_selection(conn: sqlite3.Connection, keys: list[str]) -> dict[str, object]:
    placeholders = ",".join("?" for _ in keys)
    rows = conn.execute(
        f"""SELECT msg_key, thread_id, date_utc, substr(subject,1,160) AS subject,
                   substr(snippet,1,280) AS excerpt FROM messages WHERE msg_key IN ({placeholders})""",
        keys,
    )
    by_key = {row["msg_key"]: row for row in rows}
    messages = [
        {"msg_key": key, "thread_id": by_key[key]["thread_id"], "date_utc": by_key[key]["date_utc"],
         "untrusted_email_data": {"subject": by_key[key]["subject"], "excerpt": by_key[key]["excerpt"]}}
        for key in keys if key in by_key
    ]
    return {"mode": "selection", "count": len(messages), "messages": messages,
            "missing_keys": [key for key in keys if key not in by_key]}


def run_archive_query(
    db_path: Path,
    *,
    fts: str | None = None,
    thread_id: str | None = None,
    contact: str | None = None,
    year: int | None = None,
    msg_key: str | None = None,
    selection: str | None = None,
    findings_mode: bool = False,
    vein: str | None = None,
    unsubscribe_plan: bool = False,
    exclude_bulk: bool = False,
    limit: int = 15,
) -> dict[str, object]:
    keys = selection_keys(selection) if selection is not None else []
    if not db_path.exists():
        raise FileNotFoundError(f"Archive SQLite index not found: {db_path}. Run `python scripts/autopsy.py` first.")
    if findings_mode:
        return query_findings_brief(db_path, vein=vein, limit=limit)
    conn = sqlite3.connect(db_path.resolve().as_uri() + "?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    try:
        if keys:
            return query_selection(conn, keys)
        if unsubscribe_plan:
            return query_unsubscribe_plan(conn, limit=limit)
        if msg_key:
            row = conn.execute("SELECT * FROM messages WHERE msg_key = ?", (msg_key.strip(),)).fetchone()
            return {
                "mode": "single_message",
                "msg_key": msg_key,
                "found": row is not None,
                "message": _row_to_safe_item(row, include_framed_body=True, body_limit=12000) if row else None,
            }
        if fts:
            return query_fts(conn, fts, limit=limit, exclude_bulk=exclude_bulk)
        if thread_id:
            return query_thread(conn, thread_id.strip())
        if contact:
            return query_contact(conn, contact, limit=limit)
        if year is not None:
            return query_year(conn, year, exclude_bulk=exclude_bulk, limit=limit)
        return query_stats(conn)
    finally:
        conn.close()


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="Surgical SQLite + FTS5 query tool for AI Agent multi-hop reasoning.")
    parser.add_argument("--db", type=Path, default=Path(".inbox-autopsy/index.sqlite"), help="Path to SQLite index")
    parser.add_argument("--fts", help="FTS5 full-text query (e.g. 'Мюнхен OR графы', '\"local-first\"', 'AZIMUT')")
    parser.add_argument("--thread", help="Reconstruct full chronological thread by thread_id")
    parser.add_argument("--contact", help="Build full dossier for an email address, name, or domain")
    parser.add_argument("--year", type=int, help="Inspect messages from a specific year stratum (e.g. 2022)")
    parser.add_argument("--selection", help="Read 1–64 selected messages by comma-separated msg_key")
    parser.add_argument("--msg", help="Inspect a specific message by msg_key with <untrusted_email_data> framing")
    parser.add_argument("--findings", action="store_true", help="Return compact context-safe findings brief (zero 3D particle bloat)")
    parser.add_argument("--vein", help="Filter --findings by vein (detonators, knowledge, synchronicity, money, spam)")
    parser.add_argument("--unsubscribe-plan", action="store_true", help="Export full bulk newsletter List-Unsubscribe audit")
    parser.add_argument("--stats", action="store_true", help="Print archive stratigraphic breakdown by year")
    parser.add_argument("--exclude-bulk", action="store_true", help="Filter out bulk_noise newsletters")
    parser.add_argument("--limit", type=int, default=15, help="Maximum records returned (default: 15)")
    parser.add_argument("--fts-b64", help="UTF-8 FTS search encoded as standard Base64")
    args = parser.parse_args(argv)
    if args.selection is not None:
        if any(x is not None for x in (args.fts, args.fts_b64, args.thread, args.contact, args.year, args.msg, args.vein)) or any((args.findings, args.stats, args.unsubscribe_plan, args.exclude_bulk)):
            parser.error("--selection must be used as a standalone query mode")
        try:
            selection_keys(args.selection)
        except ValueError as exc:
            parser.error(str(exc))
    if args.fts_b64 is not None:
        if args.fts is not None:
            parser.error("choose one of --fts and --fts-b64")
        try:
            args.fts = base64.b64decode(args.fts_b64, validate=True).decode("utf-8")
        except ValueError:
            parser.error("invalid Base64 or UTF-8 in --fts-b64")

    payload = run_archive_query(
        args.db,
        fts=args.fts,
        thread_id=args.thread,
        contact=args.contact,
        year=args.year,
        msg_key=args.msg,
        selection=args.selection,
        findings_mode=args.findings,
        vein=args.vein,
        unsubscribe_plan=args.unsubscribe_plan,
        exclude_bulk=args.exclude_bulk,
        limit=args.limit,
    )
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
