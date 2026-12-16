"""Read-only mail harvesting and SQLite + FTS5 local indexer.

Supports:
- `--demo`: Synthetic multi-year founder archive (`fixtures/demo_founder_500.mbox`)
- `--source mbox`: Local Google Takeout / Thunderbird / Apple Mail `.mbox` files
- `--source gmail-cli`: Read-only `gmail readonly ...` subprocess queries
- `--source imap`: Protocol-enforced read-only IMAP (`EXAMINE` + `BODY.PEEK[]`)

Zero external dependencies (Python 3.10+ stdlib only).
"""

from __future__ import annotations

import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import email
from email.header import decode_header
from email.message import Message
import email.policy
from email.utils import format_datetime, getaddresses, parsedate_to_datetime
import hashlib
import imaplib
import json
import mailbox
import os
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import quote

# Allow running both as `python scripts/harvest.py` and `python -m scripts.harvest`
if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.sanitize import detect_injection_flags, sanitize_email_body, scrub_secrets, scrub_url


_SUBJECT_PREFIX_RE = re.compile(
    r"^(?:\s*(?:re|fwd?|aw|wg|ответ|на|пересл)\s*(?:\[\d+\])?\s*:\s*)+",
    re.IGNORECASE,
)

# Multi-currency extraction supporting RUB (₽ / руб), USD ($ / USD), EUR (€ / EUR), GBP (£ / GBP)
_AMOUNT_PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    # Prefix symbol: $19.99, €400, £12.50
    (
        "prefix",
        re.compile(
            r"(?<![A-Za-z0-9])(\$|€|£)\s*(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![0-9])"
        ),
        "sym_first",
    ),
    # Prefix code: USD 29.00, EUR 400, RUB 14500
    (
        "code_prefix",
        re.compile(
            r"\b(USD|EUR|GBP|RUB)\s*(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\b",
            re.IGNORECASE,
        ),
        "code_first",
    ),
    # Suffix symbol/word: 14 800 ₽, 14800.00 руб., 400 €, 29.99 USD
    (
        "suffix",
        re.compile(
            r"(?<![A-Za-z0-9/-])(\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d{1,2})?|\d{1,7}(?:[.,]\d{1,2})?)\s*"
            r"(₽|руб\.?|р\.(?=\s|$)|USD|EUR|GBP|RUB|€|\$|£)(?![A-Za-zА-Яа-я0-9])",
            re.IGNORECASE,
        ),
        "val_first",
    ),
)

_CURRENCY_MAP = {
    "$": "USD",
    "usd": "USD",
    "€": "EUR",
    "eur": "EUR",
    "£": "GBP",
    "gbp": "GBP",
    "₽": "RUB",
    "rub": "RUB",
    "руб": "RUB",
    "руб.": "RUB",
    "р.": "RUB",
}

_BULK_LOCALPART_RE = re.compile(
    r"^(?:no-?reply[\w.-]*|noreply[\w.-]*|news(?:letter)?|marketing|promo(?:tions)?|digest|updates?|"
    r"booking|reservations?|support|orders?|billing|notifications?|e-?ticket|reise|customer\.service|"
    r"info|hello|bounce|mailer-daemon)@",
    re.IGNORECASE,
)

_TRANSACTIONAL_HINT_RE = re.compile(
    r"\b(?:receipt|invoice|billing|payment|order|booking|reservation|ticket|flight|refund|trial|subscription|"
    r"warranty|confirm|welcome|verify|account|"
    r"чек|офд|оплат\w*|сч[её]т|брон\w*|заказ\w*|билет\w*|рейс\w*|возврат\w*|подписк\w*|пробн\w*|гаранти\w*|акт)\b",
    re.IGNORECASE,
)


def decode_mime_header(raw_val: str | None) -> str:
    """Safely decode RFC 2047 headers across UTF-8, Windows-1251, KOI8-R, and Latin-1."""
    if not raw_val:
        return ""
    if isinstance(raw_val, str) and "=?" not in raw_val:
        return raw_val.strip()
    parts: list[str] = []
    try:
        for chunk, enc in decode_header(str(raw_val)):
            if isinstance(chunk, bytes):
                for candidate_enc in (enc, "utf-8", "windows-1251", "koi8-r", "latin-1"):
                    if not candidate_enc:
                        continue
                    try:
                        parts.append(chunk.decode(candidate_enc, errors="strict"))
                        break
                    except (LookupError, UnicodeDecodeError):
                        continue
                else:
                    parts.append(chunk.decode("utf-8", errors="replace"))
            else:
                parts.append(str(chunk))
    except Exception:
        return str(raw_val).strip()
    return re.sub(r"\s+", " ", "".join(parts)).strip()


def normalize_subject(subject: str) -> str:
    cleaned = _SUBJECT_PREFIX_RE.sub("", subject or "").strip()
    return re.sub(r"\s+", " ", cleaned).lower()


def _extract_amounts_from_segment(segment: str, seen: set[tuple[str, float]], out: list[dict[str, object]]) -> None:
    for _, pattern, order in _AMOUNT_PATTERNS:
        for match in pattern.finditer(segment):
            # Skip FX rate definitions such as "$1 = 98.50 ₽" or "1 USD = 95 RUB"
            tail_after = segment[match.end() : match.end() + 8]
            if re.match(r"^\s*=\s*\d", tail_after):
                continue

            if order in {"sym_first", "code_first"}:
                raw_cur, raw_num = match.group(1), match.group(2)
            else:
                raw_num, raw_cur = match.group(1), match.group(2)

            cur = _CURRENCY_MAP.get(raw_cur.strip().lower())
            if not cur:
                continue

            num_clean = raw_num.replace("\u00a0", "").replace(" ", "")
            if "," in num_clean and "." in num_clean:
                if num_clean.rfind(",") > num_clean.rfind("."):
                    num_clean = num_clean.replace(".", "").replace(",", ".")
                else:
                    num_clean = num_clean.replace(",", "")
            elif "," in num_clean:
                tail = num_clean.split(",")[-1]
                if len(tail) in {1, 2}:
                    num_clean = num_clean.replace(",", ".")
                else:
                    num_clean = num_clean.replace(",", "")

            try:
                value = round(float(num_clean), 2)
            except ValueError:
                continue

            if value <= 0 or value > 50_000_000:
                continue
            key = (cur, value)
            if key not in seen:
                seen.add(key)
                out.append({"currency": cur, "amount": value, "raw": match.group(0).strip()})


def extract_amounts(text: str) -> list[dict[str, object]]:
    """Extract normalized currency amounts prioritizing the Subject line before body footnotes."""
    found: list[dict[str, object]] = []
    seen: set[tuple[str, float]] = set()
    first_nl = text.find("\n")
    if first_nl != -1:
        _extract_amounts_from_segment(text[:first_nl], seen, found)
        _extract_amounts_from_segment(text[first_nl + 1 :], seen, found)
    else:
        _extract_amounts_from_segment(text, seen, found)
    return found[:12]


def _decode_part_bytes(part: Message) -> str:
    payload = part.get_payload(decode=True)
    if payload is None:
        raw_str = part.get_payload()
        return raw_str if isinstance(raw_str, str) else ""
    charset = part.get_content_charset()
    for enc in (charset, "utf-8", "windows-1251", "koi8-r", "latin-1"):
        if not enc:
            continue
        try:
            return payload.decode(enc, errors="strict")
        except (LookupError, UnicodeDecodeError):
            continue
    return payload.decode("utf-8", errors="replace")


def extract_body_and_attachments(msg: Message) -> tuple[str, bool, list[str], str]:
    """Return `(best_body, is_html, attachment_filenames, shadow_plain_text)` from a MIME message."""
    plain_parts: list[str] = []
    html_parts: list[str] = []
    attachments: list[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            if part.is_multipart():
                continue
            disp = (part.get_content_disposition() or "").lower()
            filename = decode_mime_header(part.get_filename())
            ctype = (part.get_content_type() or "text/plain").lower()

            if filename or disp == "attachment":
                att_name = filename or f"attachment.{ctype.split('/')[-1]}"
                attachments.append(att_name)
                continue

            if ctype == "text/plain":
                plain_parts.append(_decode_part_bytes(part))
            elif ctype == "text/html":
                html_parts.append(_decode_part_bytes(part))
            elif ctype == "text/calendar":
                attachments.append("invite.ics")
                plain_parts.append(_decode_part_bytes(part))
    else:
        ctype = (msg.get_content_type() or "text/plain").lower()
        decoded = _decode_part_bytes(msg)
        if ctype == "text/html":
            html_parts.append(decoded)
        else:
            plain_parts.append(decoded)

    # Always prefer HTML when present (what mail clients show to humans) so _SafeHTMLTextExtractor
    # strips all CSS/stylesheet-hidden payloads, while keeping plain_parts for shadow-smuggling inspection.
    joined_plain = "\n".join(plain_parts)
    if html_parts:
        return "\n".join(html_parts), True, attachments, joined_plain
    return joined_plain, False, attachments, ""


def build_gmail_deep_link(gmail_id: str | None, rfc_msg_id: str | None) -> str:
    if gmail_id:
        return f"https://mail.google.com/mail/u/0/#all/{quote(gmail_id)}"
    if rfc_msg_id:
        stripped = rfc_msg_id.strip().strip("<>")
        return f"https://mail.google.com/mail/u/0/#search/{quote(f'rfc822msgid:{stripped}')}"
    return "https://mail.google.com/mail/u/0/#inbox"


def parse_unsubscribe_target(raw_header: str | None) -> str:
    if not raw_header:
        return ""
    http_match = re.search(r"<(https?://[^>]+)>", raw_header, re.IGNORECASE)
    if http_match:
        return scrub_url(http_match.group(1))
    mailto_match = re.search(r"<(mailto:[^>]+)>", raw_header, re.IGNORECASE)
    if mailto_match:
        return mailto_match.group(1)
    return ""


def init_sqlite_db(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        raise FileExistsError(db_path)

    conn = sqlite3.connect(str(db_path))
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")

    conn.executescript(
        """
        CREATE TABLE meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE messages (
            msg_key TEXT PRIMARY KEY,
            rfc_msg_id TEXT,
            in_reply_to TEXT,
            references_json TEXT,
            gmail_id TEXT,
            thread_id TEXT NOT NULL,
            date_utc TEXT NOT NULL,
            timestamp INTEGER NOT NULL,
            year INTEGER NOT NULL,
            local_hour INTEGER NOT NULL DEFAULT 12,
            local_minute INTEGER NOT NULL DEFAULT 0,
            local_weekday INTEGER NOT NULL DEFAULT 0,
            from_name TEXT,
            from_email TEXT NOT NULL,
            from_domain TEXT NOT NULL,
            to_emails_json TEXT NOT NULL,
            to_names_json TEXT NOT NULL DEFAULT '[]',
            cc_emails_json TEXT NOT NULL,
            is_from_me INTEGER NOT NULL DEFAULT 0,
            mail_class TEXT NOT NULL,
            has_list_unsubscribe INTEGER NOT NULL DEFAULT 0,
            unsubscribe_target TEXT,
            subject TEXT NOT NULL,
            norm_subject TEXT NOT NULL,
            clean_body TEXT NOT NULL,
            snippet TEXT NOT NULL,
            attachments_json TEXT NOT NULL,
            urls_json TEXT NOT NULL,
            amounts_json TEXT NOT NULL,
            injection_flags_json TEXT NOT NULL,
            gmail_link TEXT NOT NULL,
            is_starred INTEGER NOT NULL DEFAULT 0
        );

        CREATE INDEX idx_messages_thread ON messages(thread_id, timestamp);
        CREATE INDEX idx_messages_from_domain ON messages(from_domain, timestamp);
        CREATE INDEX idx_messages_from_email ON messages(from_email, timestamp);
        CREATE INDEX idx_messages_class ON messages(mail_class, timestamp);
        CREATE INDEX idx_messages_year ON messages(year);

        CREATE VIRTUAL TABLE messages_fts USING fts5(
            msg_key UNINDEXED,
            subject,
            clean_body,
            from_name,
            from_email,
            attachments_text
        );
        """
    )
    return conn


def classify_mail(
    from_email: str,
    to_emails: list[str],
    has_list_unsub: bool,
    precedence: str,
    subject: str,
    clean_body: str,
    amounts: list[dict[str, object]],
    is_from_me: bool,
) -> str:
    """Deterministic 0-token classification: `human`, `transactional`, or `bulk_noise`."""
    if is_from_me:
        return "human"

    is_bulk_header = has_list_unsub or precedence.lower() in {"bulk", "list", "junk"}
    is_noreply = bool(_BULK_LOCALPART_RE.search(from_email))
    combined_sample = f"{subject}\n{clean_body[:1500]}"
    has_tx_signal = bool(amounts) or bool(_TRANSACTIONAL_HINT_RE.search(combined_sample))

    # Receipts, bookings, trials, flights, and account confirmations often include List-Unsubscribe
    # or come from noreply@; preserve them as transactional rather than discarding as marketing noise.
    if has_tx_signal and (is_bulk_header or is_noreply):
        # Differentiate actual receipts/bookings/trials from "50% OFF SALE!" newsletters
        promo_spam = re.search(
            r"\b(?:\d{1,2}%\s*off|black\s+friday|cyber\s+monday|flash\s+sale|распродаж\w*|скидк\w+\s+до\s+\d+%)\b",
            subject,
            re.IGNORECASE,
        )
        hard_receipt = re.search(
            r"\b(?:receipt|invoice|booking|reservation|flight|ticket|refund|trial|confirm|welcome|"
            r"чек|оплат\w*|сч[её]т|брон\w*|билет\w*|рейс\w*|возврат\w*|пробн\w*|гаранти\w*)\b",
            subject,
            re.IGNORECASE,
        )
        if promo_spam and not hard_receipt:
            return "bulk_noise"
        return "transactional"

    if is_bulk_header or is_noreply:
        return "bulk_noise"

    if len(to_emails) <= 8:
        return "human"
    return "bulk_noise"


def _parse_mime_record(
    msg: Message,
    idx: int,
    gmail_id: str | None = None,
    explicit_thread_id: str | None = None,
) -> dict[str, object] | None:
    raw_msgid = decode_mime_header(msg.get("Message-ID")).strip()
    in_reply_to = decode_mime_header(msg.get("In-Reply-To")).strip()
    raw_refs = decode_mime_header(msg.get("References"))
    refs = [tok.strip() for tok in re.findall(r"<[^>]+>", raw_refs)] if raw_refs else []
    if in_reply_to and in_reply_to not in refs:
        refs.append(in_reply_to)

    raw_subject = decode_mime_header(msg.get("Subject"))
    subject_inj_flags = detect_injection_flags(raw_subject)
    subject = scrub_secrets(raw_subject) or "(no subject)"
    norm_subj = normalize_subject(subject)

    from_pairs = getaddresses([decode_mime_header(msg.get("From"))])
    if from_pairs:
        from_name, from_email = from_pairs[0][0].strip(), from_pairs[0][1].strip().lower()
    else:
        from_name, from_email = "", "unknown@unknown.invalid"
    if "@" not in from_email:
        from_email = "unknown@unknown.invalid"
    from_domain = from_email.split("@", 1)[1].lower()

    to_pairs = getaddresses([decode_mime_header(v) for v in msg.get_all("To", [])])
    cc_pairs = getaddresses([decode_mime_header(v) for v in msg.get_all("Cc", [])])
    delivered_pairs = getaddresses(
        [decode_mime_header(v) for v in msg.get_all("Delivered-To", []) + msg.get_all("X-Original-To", [])]
    )

    to_emails = [addr.strip().lower() for _, addr in to_pairs if "@" in addr]
    to_names = [scrub_secrets(n.strip()) for n, addr in (to_pairs + cc_pairs) if n.strip() and "@" in addr and "@" not in n]
    cc_emails = [addr.strip().lower() for _, addr in cc_pairs if "@" in addr]
    delivered_emails = [addr.strip().lower() for _, addr in delivered_pairs if "@" in addr]

    raw_date = decode_mime_header(msg.get("Date"))
    dt: datetime | None = None
    if raw_date:
        try:
            dt = parsedate_to_datetime(raw_date)
        except Exception:
            dt = None
    if dt is None:
        # Fallback to Received header date after ';'
        for rcv in msg.get_all("Received", []):
            if ";" in str(rcv):
                tail_dt = str(rcv).rsplit(";", 1)[-1].strip()
                try:
                    dt = parsedate_to_datetime(tail_dt)
                    if dt is not None:
                        break
                except Exception:
                    continue
    date_known = dt is not None
    if dt is None:
        dt = datetime(1970, 1, 1, tzinfo=timezone.utc)  # Storage sentinel paired with empty date_utc.

    has_explicit_tz = dt.tzinfo is not None and dt.utcoffset() is not None
    orig_offset_min = int(dt.utcoffset().total_seconds() // 60) if has_explicit_tz else None  # type: ignore[union-attr]
    local_hour = dt.hour
    local_minute = dt.minute
    local_weekday = dt.weekday()
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)

    raw_body, is_html, attachments, shadow_plain = extract_body_and_attachments(msg)
    sanitized = sanitize_email_body(raw_body, is_html=is_html)
    combined_inj_flags = list(sanitized.injection_flags)
    for sf in subject_inj_flags:
        if sf not in combined_inj_flags:
            combined_inj_flags.append(sf)
    if shadow_plain:
        shadow_flags = detect_injection_flags(shadow_plain)
        for shf in shadow_flags:
            tag_f = f"plain_shadow:{shf}"
            if tag_f not in combined_inj_flags:
                combined_inj_flags.append(tag_f)

    amounts = extract_amounts(f"{subject}\n{sanitized.clean_text[:4000]}")

    list_unsub_raw = msg.get("List-Unsubscribe")
    has_list_unsub = bool(list_unsub_raw)
    unsub_target = parse_unsubscribe_target(list_unsub_raw)
    precedence = decode_mime_header(msg.get("Precedence"))

    stable_seed = raw_msgid or hashlib.sha256(msg.as_bytes()).hexdigest()
    msg_key = hashlib.sha1(stable_seed.encode("utf-8", errors="replace")).hexdigest()[:16]

    return {
        "msg_key": msg_key,
        "rfc_msg_id": raw_msgid,
        "in_reply_to": in_reply_to,
        "references": refs,
        "gmail_id": gmail_id or "",
        "explicit_thread_id": explicit_thread_id or "",
        "date_utc": dt.strftime("%Y-%m-%dT%H:%M:%SZ") if date_known else "",
        "timestamp": int(dt.timestamp()),
        "year": dt.year if date_known else 0,
        "is_starred": "F" in str(msg.get("X-Status", "")) or any(
            label.strip().lower() in {"starred", r"\starred"} for label in str(msg.get("X-Gmail-Labels", "")).split(",")
        ),
        "local_hour": local_hour,
        "local_minute": local_minute,
        "local_weekday": local_weekday,
        "orig_offset_min": orig_offset_min if date_known else None,
        "from_name": scrub_secrets(from_name),
        "from_email": from_email,
        "from_domain": from_domain,
        "to_emails": to_emails,
        "to_names": to_names[:12],
        "cc_emails": cc_emails,
        "delivered_emails": delivered_emails,
        "has_list_unsubscribe": 1 if has_list_unsub else 0,
        "unsubscribe_target": unsub_target,
        "precedence": precedence,
        "subject": subject,
        "norm_subject": norm_subj,
        "clean_body": sanitized.clean_text[:12000],
        "snippet": re.sub(r"\s+", " ", sanitized.clean_text)[:280],
        "attachments": attachments[:20],
        "urls": sanitized.urls,
        "amounts": amounts,
        "injection_flags": combined_inj_flags,
        "sent_label": any(x.strip().lower() in {"sent", r"\sent", "отправленные"}
                          for x in str(msg.get("X-Gmail-Labels", "")).split(",")),
        "gmail_link": build_gmail_deep_link(gmail_id, raw_msgid)
                      if gmail_id or (raw_msgid and msg.get("X-Gmail-Labels")) else "",
    }


def infer_owner_emails(records: list[dict[str, object]], explicit_me: list[str] | None = None) -> set[str]:
    if explicit_me:
        return {e.strip().lower() for e in explicit_me if "@" in e}

    delivered_counts: Counter[str] = Counter()
    participant_counts: Counter[str] = Counter()
    sent_counts: Counter[str] = Counter()
    for rec in records:
        if rec.get("sent_label") and rec["from_email"] != "unknown@unknown.invalid":
            sent_counts[str(rec["from_email"])] += 1
        for addr in rec.get("delivered_emails", []):  # type: ignore[union-attr]
            delivered_counts[str(addr)] += 3
        for addr in rec.get("to_emails", []):  # type: ignore[union-attr]
            if not _BULK_LOCALPART_RE.search(str(addr)):
                participant_counts[str(addr)] += 1
        f_addr = str(rec["from_email"])
        if not _BULK_LOCALPART_RE.search(f_addr) and not rec["has_list_unsubscribe"]:
            participant_counts[f_addr] += 1

    if delivered_counts:
        top_addr, _ = delivered_counts.most_common(1)[0]
        owners = {top_addr}
        # Include obvious secondary alias sharing same localpart or top frequency
        for addr, cnt in delivered_counts.most_common(3):
            if cnt >= delivered_counts[top_addr] * 0.25:
                owners.add(addr)
        return owners

    for counts in (sent_counts, participant_counts):
        leaders = counts.most_common(2)
        if leaders and (len(leaders) == 1 or leaders[0][1] > leaders[1][1]):
            if counts is sent_counts or leaders[0][1] > 1:
                return {leaders[0][0]}
    return set()


def assign_threads_and_persist(
    conn: sqlite3.Connection,
    records: list[dict[str, object]],
    source_label: str,
    explicit_me: list[str] | None = None,
) -> dict[str, object]:
    """Resolve RFC-2822 thread trees, classify noise vs signal, and write SQLite + FTS5."""
    records.sort(key=lambda r: int(r["timestamp"]))  # type: ignore[arg-type]
    owner_emails = infer_owner_emails(records, explicit_me)

    # Infer owner's home timezone offset (in minutes) from outbound `is_from_me` messages
    owner_offsets = [
        int(rec["orig_offset_min"])  # type: ignore[arg-type]
        for rec in records
        if str(rec["from_email"]) in owner_emails and rec.get("orig_offset_min") is not None
    ]
    home_offset_min: int | None = Counter(owner_offsets).most_common(1)[0][0] if owner_offsets else None
    home_tz = timezone(timedelta(minutes=home_offset_min)) if home_offset_min is not None else None

    msgid_to_thread: dict[str, str] = {}
    subj_participant_to_thread: dict[tuple[str, str], tuple[str, int]] = {}

    class_counts: Counter[str] = Counter()
    msg_rows: list[tuple[object, ...]] = []
    fts_rows: list[tuple[object, ...]] = []

    for rec in records:
        rfc_id = str(rec["rfc_msg_id"])
        refs: list[str] = list(rec["references"])  # type: ignore[arg-type]
        explicit_tid = str(rec["explicit_thread_id"])
        ts = int(rec["timestamp"])  # type: ignore[arg-type]
        norm_subj = str(rec["norm_subject"])
        from_email = str(rec["from_email"])
        to_emails: list[str] = list(rec["to_emails"])  # type: ignore[arg-type]

        is_from_me = int(from_email in owner_emails and rec.get("mail_status") != "draft")

        # Identify counterparty key for subject-based thread fallback within 45 days
        counterparties = [a for a in ([from_email] + to_emails) if a not in owner_emails]
        primary_cp = counterparties[0] if counterparties else from_email

        thread_id = explicit_tid
        if not thread_id:
            for ref in refs:
                if ref in msgid_to_thread:
                    thread_id = msgid_to_thread[ref]
                    break
        if not thread_id and norm_subj and len(norm_subj) >= 5:
            prev = subj_participant_to_thread.get((norm_subj, primary_cp))
            if prev and (ts - prev[1]) <= 45 * 86400:
                thread_id = prev[0]
        if not thread_id:
            seed = refs[0] if refs else (rfc_id or str(rec["msg_key"]))
            thread_id = "thr_" + hashlib.sha1(seed.encode("utf-8", errors="replace")).hexdigest()[:14]

        if rfc_id:
            msgid_to_thread[rfc_id] = thread_id
        for ref in refs:
            msgid_to_thread.setdefault(ref, thread_id)
        if norm_subj:
            subj_participant_to_thread[(norm_subj, primary_cp)] = (thread_id, ts)

        mail_class = classify_mail(
            from_email=from_email,
            to_emails=to_emails,
            has_list_unsub=bool(rec["has_list_unsubscribe"]),
            precedence=str(rec["precedence"]),
            subject=str(rec["subject"]),
            clean_body=str(rec["clean_body"]),
            amounts=list(rec["amounts"]),  # type: ignore[arg-type]
            is_from_me=bool(is_from_me),
        )
        mail_class = rec.get("mail_status") or mail_class
        class_counts[mail_class] += 1

        # Normalize local_hour / local_minute / local_weekday to owner's home timezone when inferred,
        # preventing `+0000` UTC server notifications at 02:00Z from firing false 03:00 AM impulses.
        if home_tz is not None and not is_from_me and rec.get("orig_offset_min") in {0, None}:
            owner_dt = datetime.fromtimestamp(ts, tz=home_tz)
            eff_hour = owner_dt.hour
            eff_min = owner_dt.minute
            eff_wday = owner_dt.weekday()
        else:
            eff_hour = int(rec["local_hour"])  # type: ignore[arg-type]
            eff_min = int(rec.get("local_minute", 0))  # type: ignore[arg-type]
            eff_wday = int(rec["local_weekday"])  # type: ignore[arg-type]

        attachments: list[str] = list(rec["attachments"])  # type: ignore[arg-type]
        msg_rows.append(
            (
                rec["msg_key"],
                rfc_id,
                rec["in_reply_to"],
                json.dumps(refs, ensure_ascii=False),
                rec["gmail_id"],
                thread_id,
                rec["date_utc"],
                ts,
                rec["year"],
                eff_hour,
                eff_min,
                eff_wday,
                rec["from_name"],
                from_email,
                rec["from_domain"],
                json.dumps(to_emails, ensure_ascii=False),
                json.dumps(rec.get("to_names", []), ensure_ascii=False),
                json.dumps(rec["cc_emails"], ensure_ascii=False),
                is_from_me,
                mail_class,
                rec["has_list_unsubscribe"],
                rec["unsubscribe_target"],
                rec["subject"],
                norm_subj,
                rec["clean_body"],
                rec["snippet"],
                json.dumps(attachments, ensure_ascii=False),
                json.dumps(rec["urls"], ensure_ascii=False),
                json.dumps(rec["amounts"], ensure_ascii=False),
                json.dumps(rec["injection_flags"], ensure_ascii=False),
                rec["gmail_link"],
                int(bool(rec.get("is_starred"))),
            )
        )
        fts_rows.append(
            (
                rec["msg_key"],
                rec["subject"],
                rec["clean_body"],
                rec["from_name"],
                from_email,
                " ".join(attachments),
            )
        )

    with conn:
        conn.executemany(
            """
            INSERT OR REPLACE INTO messages VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            msg_rows,
        )
        conn.executemany(
            "INSERT INTO messages_fts (msg_key, subject, clean_body, from_name, from_email, attachments_text) VALUES (?, ?, ?, ?, ?, ?)",
            fts_rows,
        )

        dates = [str(rec["date_utc"]) for rec in records if rec["date_utc"]]
        min_date = min(dates, default="")
        max_date = max(dates, default="")
        meta_items = {
            "source": source_label,
            "owner_emails": json.dumps(sorted(owner_emails), ensure_ascii=False),
            "total_messages": str(len(records)),
            "human_messages": str(class_counts["human"]),
            "transactional_messages": str(class_counts["transactional"]),
            "bulk_noise_messages": str(class_counts["bulk_noise"]),
            "min_date_utc": min_date,
            "max_date_utc": max_date,
        }
        conn.executemany(
            "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
            list(meta_items.items()),
        )

    return {
        "source": source_label,
        "owner_emails": sorted(owner_emails),
        "total_messages": len(records),
        "human_messages": class_counts["human"],
        "transactional_messages": class_counts["transactional"],
        "bulk_noise_messages": class_counts["bulk_noise"],
        "min_date_utc": min_date,
        "max_date_utc": max_date,
    }


def load_records_from_mbox(mbox_path: Path, max_messages: int = 0, coverage=None) -> list[dict[str, object]]:
    paths: list[Path] = []
    if mbox_path.is_dir():
        paths.extend(sorted(mbox_path.rglob("*.mbox")))
        if not paths:
            raise ValueError("No .mbox files found. Extract the mail export before importing.")
    elif mbox_path.is_file():
        if mbox_path.suffix.lower() == ".zip":
            raise ValueError("Extract the mail export before importing its .mbox files.")
        paths.append(mbox_path)
    else:
        raise FileNotFoundError(f"Mbox path does not exist: {mbox_path}")

    records: list[dict[str, object]] = []
    idx = 0
    for p in paths:
        box = mailbox.mbox(str(p), create=False)
        try:
            if coverage is not None:
                coverage["discovered"] += len(box)
            for key in box.iterkeys():
                if max_messages > 0 and idx >= max_messages:
                    if coverage is not None:
                        coverage["limited"] = True
                    break
                idx += 1
                msg = box[key]
                parsed = _parse_mime_record(msg, idx=idx)
                if parsed is not None:
                    records.append(parsed)
                elif coverage is not None:
                    coverage["failed"] += 1
        finally:
            box.close()
    return records


def load_records_from_imap_readonly(
    host: str,
    port: int = 993,
    folder: str = "INBOX",
    max_messages: int = 5000,
    coverage=None,
) -> list[dict[str, object]]:
    """Harvest messages over SSL IMAP strictly using RFC 3501 `EXAMINE` (readonly=True) + `BODY.PEEK[]`."""
    user = os.environ.get("INBOX_AUTOPSY_IMAP_USER", "").strip()
    app_password = os.environ.get("INBOX_AUTOPSY_IMAP_APP_PASSWORD", "").strip()
    if not user or not app_password:
        raise RuntimeError(
            "IMAP requires environment variables INBOX_AUTOPSY_IMAP_USER and "
            "INBOX_AUTOPSY_IMAP_APP_PASSWORD (never pass passwords on the CLI)."
        )

    records: list[dict[str, object]] = []

    client = imaplib.IMAP4_SSL(host, port)
    try:
        client.login(user, app_password)
        folders_to_probe = [folder]
        if folder.upper() == "INBOX":
            folders_to_probe.extend(["[Gmail]/Sent Mail", "Sent", "Sent Items"])

        idx = 0
        for cand_folder in folders_to_probe:
            try:
                mailbox_name = f'"{cand_folder}"' if " " in cand_folder else cand_folder
                status, _ = client.select(mailbox_name, readonly=True)
            except Exception:
                status = "NO"
            if status != "OK":
                if cand_folder == folder:
                    raise RuntimeError(f"IMAP EXAMINE failed for folder {folder!r}")
                continue

            if coverage is not None:
                coverage.setdefault("folders", []).append(cand_folder)
            status, data = client.search(None, "ALL")
            if coverage is not None:
                if status != "OK":
                    coverage["failed"] += 1
                elif data and data[0]:
                    coverage["discovered"] += len(data[0].split())
            if status != "OK" or not data or not data[0]:
                continue

            all_uids = data[0].split()
            remaining = max_messages - idx
            if max_messages > 0 and len(all_uids) > remaining:
                if coverage is not None:
                    coverage["limited"] = True
                if remaining <= 0:
                    continue
                all_uids = all_uids[-remaining:]

            batch_size = 100
            for start in range(0, len(all_uids), batch_size):
                chunk = b",".join(all_uids[start : start + batch_size])
                f_status, msg_data = client.fetch(chunk, "(FLAGS BODY.PEEK[])")
                if f_status != "OK" or not msg_data:
                    if coverage is not None:
                        coverage["failed"] += len(all_uids[start : start + batch_size])
                    continue
                if coverage is not None:
                    received = sum(isinstance(it, tuple) and len(it) >= 2 and isinstance(it[1], (bytes, bytearray)) for it in msg_data)
                    coverage["failed"] += max(0, len(all_uids[start : start + batch_size]) - received)
                for item in msg_data:
                    if max_messages > 0 and idx >= max_messages:
                        break
                    if isinstance(item, tuple) and len(item) >= 2 and isinstance(item[1], (bytes, bytearray)):
                        idx += 1
                        mime_msg = email.message_from_bytes(item[1], policy=email.policy.default)
                        parsed = _parse_mime_record(mime_msg, idx=idx)
                        if parsed is not None:
                            if host.lower() in {"imap.gmail.com", "imap.googlemail.com"} and parsed["rfc_msg_id"]:
                                parsed["gmail_link"] = build_gmail_deep_link(None, str(parsed["rfc_msg_id"]))
                            if cand_folder in {"[Gmail]/Sent Mail", "Sent", "Sent Items"}:
                                parsed["sent_label"] = True
                            parsed["is_starred"] = bool(parsed["is_starred"] or br"\flagged" in item[0].lower())
                            records.append(parsed)
    finally:
        try:
            client.logout()
        except Exception:
            pass
    return records


# Targeted surgical Gmail queries to cover high-value financial, travel, promise, and human threads
_GMAIL_SURGICAL_QUERIES: tuple[tuple[str, int], ...] = (
    ("receipt OR invoice OR payment OR billing OR subscription OR trial OR refund OR voucher", 60),
    ("чек OR оплата OR счет OR бронь OR бронирование OR возврат OR подписка OR гарантия", 60),
    ("flight OR booking OR hotel OR reservation OR ticket OR рейс OR билет OR отель", 40),
    ("in:sent (пришлю OR скину OR отправлю OR вернусь OR \"I'll send\" OR \"will send\" OR \"follow up\")", 50),
    ("-category:promotions -category:social -category:updates", 80),
    ("welcome OR \"verify your email\" OR \"confirm your email\" OR регистрация", 40),
)


def _parse_gmail_cli_text_blocks(raw_output: str, start_idx: int = 0) -> list[dict[str, object]]:
    """Parse plain-text blocks emitted by `gmail readonly read` into indexable records."""
    records: list[dict[str, object]] = []
    # Split on standard Message ID separator lines produced by gmail CLI
    blocks = re.split(r"(?:^|\n)(?:={10,}|-{10,})\n?(?=ID:|Message ID:)", raw_output)
    if len(blocks) <= 1 and ("From:" in raw_output and "Subject:" in raw_output):
        blocks = [raw_output]

    idx = start_idx
    for block in blocks:
        block = block.strip()
        if not block or "From:" not in block:
            continue
        idx += 1
        id_m = re.search(r"^(?:Message\s+)?ID:\s*(\S+)", block, re.MULTILINE)
        thr_m = re.search(r"^Thread(?:\s+ID)?:\s*(\S+)", block, re.MULTILINE)
        from_m = re.search(r"^From:\s*(.+)$", block, re.MULTILINE)
        to_m = re.search(r"^To:\s*(.+)$", block, re.MULTILINE)
        date_m = re.search(r"^Date:\s*(.+)$", block, re.MULTILINE)
        subj_m = re.search(r"^Subject:\s*(.+)$", block, re.MULTILINE)

        header_end = block.find("\n\n")
        body_part = block[header_end + 2 :].strip() if header_end != -1 else block

        synthetic = Message()
        if from_m:
            synthetic["From"] = from_m.group(1).strip()
        if to_m:
            synthetic["To"] = to_m.group(1).strip()
        if date_m:
            synthetic["Date"] = date_m.group(1).strip()

        if subj_m:
            synthetic["Subject"] = subj_m.group(1).strip()
        gid = id_m.group(1).strip() if id_m else ""
        tid = thr_m.group(1).strip() if thr_m else ""
        if gid:
            synthetic["Message-ID"] = f"<{gid}@gmail.cli.local>"
        synthetic.set_payload(body_part, charset="utf-8")

        parsed = _parse_mime_record(synthetic, idx=idx, gmail_id=gid, explicit_thread_id=tid)
        if parsed is not None:
            records.append(parsed)
    return records


def load_records_from_gmail_cli(max_per_query: int = 50, max_messages: int = 0) -> list[dict[str, object]]:
    """Harvest high-signal messages strictly via `gmail readonly read` subprocess calls."""

    records: list[dict[str, object]] = []

    for query, default_cap in _GMAIL_SURGICAL_QUERIES:
        cap = min(max_per_query, default_cap)
        if max_messages > 0:
            cap = min(cap, max_messages - len(records))
            if cap <= 0:
                break
        cmd = ["gmail", "readonly", "read", "--max", str(cap), "--", query]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            shell=False,
            check=False,
        )
        if proc.returncode != 0:
            err_msg = (proc.stderr or proc.stdout or "").strip()
            if "403" in err_msg or "ACCESS_TOKEN_SCOPE_INSUFFICIENT" in err_msg:
                raise RuntimeError(
                    "Gmail CLI returned 403 ACCESS_TOKEN_SCOPE_INSUFFICIENT. "
                    "Reconnect the Gmail plugin with mail read scopes in Plugins Manager, "
                    "or run Inbox Autopsy on a local Google Takeout .mbox file (`--source mbox`)."
                )
            raise RuntimeError(f"`gmail readonly read` failed (exit {proc.returncode}): {err_msg[:400]}")

        parsed_batch = _parse_gmail_cli_text_blocks(proc.stdout, start_idx=len(records))
        records.extend(parsed_batch[:cap])

    return records


def load_gmail_snapshot(directory: Path, max_messages: int, coverage: dict):
    manifest = json.loads((directory / "manifest.jsonl").read_text(encoding="utf-8-sig"))
    ids = manifest.get("ids")
    owner = manifest.get("owner", "")
    if (manifest.get("provider") != "gmail" or not isinstance(ids, list) or not ids
            or not all(isinstance(k, str) and re.fullmatch("[0-9a-fA-F]{1,32}", k) for k in ids)
            or len(set(ids)) != len(ids) or not isinstance(owner, str) or "@" not in owner):
        raise ValueError("Invalid Gmail snapshot manifest")
    wanted = set(ids[:max_messages] if max_messages else ids)
    coverage.update(discovered=len(ids), limited=len(wanted) < len(ids) or manifest.get("exhausted") is not True,
                    snippets=0, clipped=0, empty_body=0, drafts=0, spam=0, sent=0)
    records = []
    files = sorted((p for p in directory.glob("*.jsonl") if p.name.startswith(("page-", "part-", "retry-"))),
                   key=lambda p: (not p.name.startswith("retry-"), p.name))
    for path in files:
        with path.open(encoding="utf-8-sig") as stream:
            for line in stream:
                row = json.loads(line)
                gid = row["g"]
                if gid not in wanted or row.get("missing"):
                    continue
                labels = row.get("l") or []
                headers = row["h"]
                msg = Message()
                for name in ("from", "to", "cc", "date", "message-id", "in-reply-to", "references",
                             "subject", "list-unsubscribe", "precedence"):
                    if headers.get(name):
                        msg[name] = re.sub(r"[\r\n\x00]", " ", str(headers[name]))[:2500]
                if row.get("d"):
                    try:
                        valid_date = parsedate_to_datetime(msg.get("Date", ""))
                    except (ValueError, OverflowError, TypeError):
                        valid_date = None
                    if not valid_date:
                        del msg["Date"]
                        msg["Date"] = format_datetime(datetime.fromtimestamp(int(row["d"])/1000, timezone.utc))
                msg["X-Gmail-Labels"] = ", ".join(labels)
                msg.set_type("text/html" if row.get("html") else "text/plain")
                msg.set_payload(row.get("b") or "", charset="utf-8")
                rec = _parse_mime_record(msg, len(records)+1, gmail_id=gid, explicit_thread_id=row.get("t"))
                if rec is None:
                    continue
                rec["msg_key"] = hashlib.sha256(("gmail:" + gid).encode()).hexdigest()[:16]
                if not rec["clean_body"] and row.get("snippet"):
                    excerpt = sanitize_email_body(str(row["snippet"]))
                    rec["clean_body"] = excerpt.clean_text[:280]
                    rec["snippet"] = rec["clean_body"]
                    rec["injection_flags"] = list(dict.fromkeys(rec["injection_flags"] + excerpt.injection_flags))
                    row["preview"] = True
                for status in ("DRAFT", "SPAM", "TRASH"):
                    if status in labels:
                        rec["mail_status"] = status.lower()
                        break
                records.append(rec)
                wanted.remove(gid)
                coverage["snippets"] += int(bool(row.get("preview")))
                coverage["clipped"] += int(bool(row.get("cut")))
                coverage["empty_body"] += int(not rec["clean_body"])
                for label, metric in (("DRAFT", "drafts"), ("SPAM", "spam"), ("SENT", "sent")):
                    coverage[metric] += int(label in labels)
    coverage["failed"] = len(wanted)
    if wanted:
        raise ValueError(f"Gmail snapshot needs {len(wanted)} more messages. Resume the missing batches.")
    return records, owner


def harvest_to_sqlite(
    db_path: Path,
    source: str,
    mbox_path: Path | None = None,
    explicit_me: list[str] | None = None,
    max_messages: int = 0,
    imap_host: str = "imap.gmail.com",
    imap_folder: str = "INBOX",
) -> dict[str, object]:
    repo_root = Path(__file__).resolve().parent.parent
    if max_messages < 0:
        raise ValueError("--max must be non-negative")
    coverage = dict(source=source, scope="", discovered=0, indexed_unique=0, duplicates=0, undated=0, failed=0, limited=False, complete=False)
    if source == "demo":
        demo_file = repo_root / "fixtures" / "demo_founder_500.mbox"
        if not demo_file.exists():
            from scripts.generate_demo_mbox import build_demo_mbox

            build_demo_mbox(demo_file)
        records = load_records_from_mbox(demo_file, max_messages=max_messages, coverage=coverage)
        source_label = "demo (synthetic fixture: fixtures/demo_founder_500.mbox)"
    elif source == "mbox":
        if not mbox_path:
            raise ValueError("--path is required when --source mbox is selected")
        records = load_records_from_mbox(mbox_path, max_messages=max_messages, coverage=coverage)
        source_label = f"mbox ({mbox_path.name})"
    elif source == "gmail-snapshot":
        if not mbox_path or not mbox_path.is_dir():
            raise ValueError("Supply a directory with the Gmail snapshot manifest and batches")
        records, owner = load_gmail_snapshot(mbox_path, max_messages, coverage)
        explicit_me = explicit_me or [owner]
        source_label = "Gmail"
    elif source == "gmail-cli":
        records = load_records_from_gmail_cli(max_per_query=max_messages or 50, max_messages=max_messages)
        source_label = "gmail-cli (readonly)"
        coverage.update(discovered=None, limited=True)
    elif source == "imap":
        records = load_records_from_imap_readonly(
            host=imap_host,
            folder=imap_folder,
            max_messages=max_messages,
            coverage=coverage,
        )
        source_label = f"imap-examine ({imap_host}/{imap_folder})"
        account = os.environ.get("INBOX_AUTOPSY_IMAP_USER", "").strip()
        if not explicit_me and "@" in account:
            explicit_me = [account]
    else:
        raise ValueError(f"Unsupported source: {source}")

    if not records:
        raise ValueError("No messages could be imported. Check the source and archive format.")
    unique = {}
    for rec in records:
        key = str(rec["msg_key"])
        previous = unique.get(key)
        if previous is None:
            unique[key] = rec
            continue
        preferred = previous if previous["date_utc"] else rec
        preferred["is_starred"] = bool(previous.get("is_starred") or rec.get("is_starred"))
        unique[key] = preferred
    coverage.update(scope=source_label, indexed_unique=len(unique), duplicates=len(records)-len(unique),
                    undated=sum(not rec["date_utc"] for rec in unique.values()),
                    complete=not coverage["limited"] and not coverage["failed"])
    records = list(unique.values())
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=db_path.parent) as tmp:
        staged = Path(tmp) / "index.sqlite"
        conn = init_sqlite_db(staged)
        try:
            summary = assign_threads_and_persist(conn, records, source_label=source_label, explicit_me=explicit_me)
            with conn:
                conn.execute("INSERT INTO meta VALUES (?, ?)", ("coverage", json.dumps(coverage, ensure_ascii=False)))
            summary["coverage"] = coverage
            conn.execute("PRAGMA journal_mode=DELETE")
        finally:
            conn.close()
        ensure_idle_index(db_path)
        staged.replace(db_path)
    return summary


def ensure_idle_index(path: Path) -> None:
    wal, shm, journal = (path.with_name(path.name + suffix) for suffix in ("-wal", "-shm", "-journal"))
    if path.is_symlink():
        raise ValueError("Choose a work directory without symlinks to other archives")
    if path.is_file() and wal.exists() and wal.stat().st_size == 0 and not journal.exists():
        conn = sqlite3.connect(path.resolve().as_uri() + "?mode=rw", uri=True, timeout=1)
        try:
            conn.execute("PRAGMA schema_version").fetchone()
        finally:
            conn.close()
    if any(sidecar.exists() for sidecar in (wal, shm, journal)):
        raise ValueError("Index in use or awaiting recovery. Choose a different work directory.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Harvest mail archive (strictly read-only) into local SQLite + FTS5.")
    parser.add_argument("--demo", action="store_true", help="Use synthetic multi-year demo mbox fixture")
    parser.add_argument(
        "--source",
        choices=("demo", "mbox", "gmail-snapshot", "gmail-cli", "imap"),
        default="demo",
        help="Read-only mail connector",
    )
    parser.add_argument("--path", type=Path, help="Path to .mbox file or directory of .mbox files")
    parser.add_argument(
        "--db",
        type=Path,
        default=Path(".inbox-autopsy/index.sqlite"),
        help="Output SQLite FTS5 database path",
    )
    parser.add_argument("--me", action="append", help="Owner email address(es); inferred automatically if omitted")
    parser.add_argument("--max", type=int, default=0, help="Optional cap on harvested messages")
    parser.add_argument("--imap-host", default="imap.gmail.com", help="IMAP SSL hostname")
    parser.add_argument("--imap-folder", default="INBOX", help="IMAP mailbox to EXAMINE read-only")
    args = parser.parse_args(argv)

    chosen_source = "demo" if args.demo else args.source
    summary = harvest_to_sqlite(
        db_path=args.db,
        source=chosen_source,
        mbox_path=args.path,
        explicit_me=args.me,
        max_messages=args.max,
        imap_host=args.imap_host,
        imap_folder=args.imap_folder,
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
