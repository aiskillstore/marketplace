"""Local-only input handling for the message-record Skill.

This module never performs network I/O.  It turns common exports into the
small generic record format understood by ``reporting.build_report``.  When a
file cannot provide both a date and a speaker reliably, it returns ``None``
instead of inventing metadata.
"""

from __future__ import annotations

import json
import re
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path


# Standalone scripts also run directly from the source checkout.
scripts_dir = Path(__file__).resolve().parent
module_root = scripts_dir if (scripts_dir / "engine").is_dir() else scripts_dir.parents[2]
if str(module_root) not in sys.path:
    sys.path.insert(0, str(module_root))

from engine.input_parser import SENDER, TEXT, TIME, field, messages, parse_date  # noqa: E402


class LocalInputError(ValueError):
    """The selected file is binary or cannot be decoded as text."""


LINE = re.compile(
    r"^\s*\[?(?P<stamp>20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}"
    r"(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\]?\s*"
    r"(?:[|｜]|[-—]\s+|\s+)\s*"
    r"(?P<speaker>[^:：|｜]+?)\s*[:：|｜]\s*(?P<text>.+?)\s*$"
)
DATE_ONLY = re.compile(
    r"^\s*\[?(20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\]?\s*$"
)
QQ_HEADER = re.compile(
    r"^\s*(20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\s+(?P<speaker>[^:：|｜]+?)\s*$"
)


def read_export(path: str | Path) -> str:
    """Read a local text export with BOM-aware, conservative decoding.

    There is no artificial upload-size check here because this function runs on
    the user's computer.  The OS still controls how much the process can read.
    """
    raw = Path(path).read_bytes()
    if raw.startswith((b"PK\x03\x04", b"%PDF", b"\x89PNG", b"\xff\xd8\xff")):
        raise LocalInputError("这个文件是二进制文件，无法作为聊天文本读取。")
    if b"\x00" in raw and not raw.startswith(
        (b"\xff\xfe", b"\xfe\xff", b"\x00\x00\xfe\xff")
    ):
        raise LocalInputError("这个文件看起来是二进制文件，无法作为聊天文本读取。")
    encodings: tuple[str, ...]
    if raw.startswith((b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff")):
        encodings = ("utf-32",)
    elif raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        encodings = ("utf-16",)
    else:
        encodings = ("utf-8-sig", "gb18030")
    for encoding in encodings:
        try:
            text = raw.decode(encoding)
        except UnicodeDecodeError:
            continue
        if "\x00" not in text:
            return text
    raise LocalInputError("无法识别文件编码，请选择可读的聊天导出文本。")


def iter_text_records(lines: Iterable[str]) -> Iterator[dict[str, str] | None]:
    """Yield transcript records, or None for a nonempty line with no recognized header."""
    active_stamp = ""
    dated_block = False
    pending = None
    for line in lines:
        line = line.strip()
        if not line:
            continue
        date_only = DATE_ONLY.fullmatch(line)
        qq_header = QQ_HEADER.fullmatch(line)
        inline = LINE.fullmatch(line)
        label = re.match(r"^([^:：]+)[:：]\s*(.*)$", line) if dated_block else None
        if pending is not None and (date_only or qq_header or inline or label):
            yield pending
            pending = None
        if date_only:
            active_stamp = date_only[1]
            dated_block = True
            pending = None
            continue
        if qq_header:
            active_stamp, speaker = qq_header.groups()
            body = ""
            dated_block = False
        elif inline:
            active_stamp, speaker, body = inline.groups()
            dated_block = False
        elif label:
            speaker, body = label.groups()
        elif pending is not None:
            pending["text"] = (pending["text"] + "\n" + line).lstrip("\n")
            continue
        else:
            yield None
            continue
        pending = {
            "sent_at": active_stamp,
            "user_key": speaker.strip(),
            "name": speaker.strip(),
            "text": body,
        }
    if pending is not None:
        yield pending


def prepare_export(text: str, year: int) -> str | None:
    """Recognize record structure across all years; filtering happens during rendering."""
    stripped = text.lstrip("\ufeff \t\r\n")
    if not stripped:
        return None
    first_line = stripped.partition("\n")[0]
    if stripped.startswith(("{", "[")) or "," in first_line or "\t" in first_line:
        try:
            for item in messages(stripped):
                if (
                    isinstance(item, dict)
                    and parse_date(field(item, TIME))
                    and field(item, SENDER)
                    and field(item, TEXT)
                ):
                    return stripped
        except (ValueError, TypeError):
            # A bracketed transcript is also a common non-JSON export.
            pass
    rows = [r for r in iter_text_records(stripped.splitlines()) if r and r["text"] and parse_date(r["sent_at"])]
    return json.dumps(rows, ensure_ascii=False) if rows else None


__all__ = ["LocalInputError", "prepare_export", "read_export"]
