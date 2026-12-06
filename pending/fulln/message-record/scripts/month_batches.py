"""Partition an export on disk, then produce size-bounded local model inputs."""

from __future__ import annotations

import codecs
import csv
import itertools
import json
import os
import sqlite3
import sys
import tempfile
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING or __package__:
    from .local_input import iter_text_records
else:
    from local_input import iter_text_records
from engine.input_parser import SENDER, TEXT, TIME, field, messages, parse_date


def _encoding(source: Path) -> str:
    with source.open("rb") as stream:
        prefix = stream.read(4)
        if prefix.startswith((codecs.BOM_UTF32_LE, codecs.BOM_UTF32_BE)):
            return "utf-32"
        if prefix.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
            return "utf-16"
        stream.seek(0)
        decoder = codecs.getincrementaldecoder("utf-8")()
        try:
            while block := stream.read(256 * 1024):
                if b"\x00" in block:
                    raise ValueError("需要可读的聊天导出文件")
                decoder.decode(block)
            decoder.decode(b"", final=True)
        except UnicodeDecodeError:
            return "gb18030"
    return "utf-8-sig"


def _records(source: Path) -> Iterator:
    with source.open(encoding=_encoding(source), newline="") as stream:
        sample = stream.read(4096).lstrip()
        stream.seek(0)
        if source.suffix.lower() in {".jsonl", ".ndjson"}:
            for line in stream:
                if line.strip():
                    yield json.loads(line)
            return
        if sample.startswith("{") or (
            sample.startswith("[") and sample[1:].lstrip()[:1] in {"{", "]"}
        ):
            yield from messages(stream.read().lstrip())
            return
        header = sample.partition("\n")[0]
        for delimiter in (",", "\t"):
            if delimiter in header:
                reader = csv.DictReader(stream, delimiter=delimiter)
                if set(reader.fieldnames or ()) & set(TIME):
                    previous_limit = csv.field_size_limit(sys.maxsize)
                    try:
                        yield from reader
                    finally:
                        csv.field_size_limit(previous_limit)
                    return
                stream.seek(0)
        yield from iter_text_records(stream)


def _store(db: sqlite3.Connection, source: Path, year: int) -> tuple[int, int]:
    db.execute("CREATE TABLE msg (stamp TEXT, sender TEXT, body TEXT)")
    undated = invalid = 0
    for record in _records(source):
        if not isinstance(record, dict):
            undated += 1
            continue
        moment = parse_date(field(record, TIME))
        if not moment:
            undated += 1
            continue
        if moment.year != year:
            continue
        if isinstance(record.get("text"), list):
            record = {
                **record,
                "text": "\n".join(x for x in record["text"] if isinstance(x, str)),
            }
        sender, body = field(record, SENDER), field(record, TEXT)
        if not sender or not body:
            invalid += 1
            continue
        db.execute(
            "INSERT INTO msg VALUES (?, ?, ?)",
            (moment.isoformat(sep=" "), sender, body),
        )
    db.execute("CREATE INDEX by_date ON msg(stamp)")
    return undated, invalid


def _month_files(month: str, rows: Iterator, directory: Path, limit: int) -> dict:
    ids: list[str] = []
    days: set[str] = set()
    buffer: list[str] = []
    count = size = 0

    def flush() -> None:
        batch = f"{month}-{len(ids) + 1:03d}"
        (directory / f"{batch}.txt").write_text("".join(buffer), encoding="utf-8")
        ids.append(batch)
        buffer.clear()

    for message_id, stamp, member, body in rows:
        count += 1
        days.add(stamp[:10])
        # Reserve space for even the largest possible part number and the final newline.
        prefix = f"{stamp} 成员{member} #{message_id}"
        digits = len(str(len(body)))
        capacity = limit - len(prefix) - 2 * digits - 6
        if capacity < 1:
            raise ValueError("批次上限容不下这条消息的编号，请提高 --max-chars")
        parts = (len(body) + capacity - 1) // capacity
        for index in range(parts):
            segment = body[index * capacity : (index + 1) * capacity]
            line = f"{prefix} [{index + 1}/{parts}] {segment}\n"
            if size + len(line) > limit and buffer:
                flush()
                size = 0
            buffer.append(line)
            size += len(line)
    if buffer:
        flush()
    return {"batches": ids, "messages": count, "active_days": len(days)}


def prepare(source: Path, year: int, output: Path, max_chars: int) -> Path:
    if not 2000 <= year <= 2100 or max_chars < 128:
        raise ValueError("年份须在 2000–2100 之间；每批至少 128 个字符")
    if os.path.lexists(output):
        raise FileExistsError(f"工作目录已存在，请用 next 继续或选一个新目录：{output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as staging:
        stage = Path(staging)
        result = stage / "result"
        result.mkdir(mode=0o700)
        months = {}
        with closing(sqlite3.connect(stage / "records.sqlite")) as db:
            undated, invalid = _store(db, source, year)
            db.execute(
                "CREATE TABLE members (id INTEGER PRIMARY KEY, sender TEXT UNIQUE)"
            )
            db.execute(
                "INSERT INTO members(sender) SELECT sender FROM msg GROUP BY sender ORDER BY MIN(rowid)"
            )
            rows = db.execute(
                "SELECT msg.rowid, stamp, members.id, body FROM msg JOIN members USING(sender) ORDER BY stamp, msg.rowid"
            )
            for month, group in itertools.groupby(rows, key=lambda r: r[1][:7]):
                months[month] = _month_files(month, group, result, max_chars)
            members = db.execute("SELECT COUNT(*) FROM members").fetchone()[0]
        if not months:
            raise ValueError(
                f"{year} 年没有可总结的带日期、发言人和正文的消息（未识别日期的条目或行：{undated}）"
            )
        totals = {
            "messages": sum(m["messages"] for m in months.values()),
            "members": members,
            "active_days": sum(m["active_days"] for m in months.values()),
        }
        manifest = {
            "year": year,
            "months": months,
            "totals": totals,
            "undated": undated,
            "invalid": invalid,
        }
        (result / "manifest.json").write_text(
            json.dumps(manifest, indent=2), encoding="utf-8"
        )
        if os.path.lexists(output):
            raise FileExistsError(output)
        result.rename(output)
    return output
