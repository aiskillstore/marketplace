"""Normalize timestamps, speakers and records in supported chat export formats."""

import csv
import io
import json
import re
from datetime import datetime, timedelta, timezone

CST = timezone(timedelta(hours=8))
SENDER = (
    "user_key",
    "Sender",
    "sender",
    "displayName",
    "author",
    "user",
    "from",
    "name",
    "发送者",
    "发言人",
    "昵称",
)
TIME = (
    "sent_at",
    "CreateTime",
    "timestamp",
    "time",
    "date",
    "created_at",
    "时间",
    "日期",
    "发送时间",
)
TEXT = ("text", "StrContent", "content", "message", "body", "内容", "消息", "消息内容")
DATE_TEXT = r"20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?"
PIPE = re.compile(rf"^({DATE_TEXT})\s*[|｜]\s*([^|｜]+?)\s*[|｜]\s*(.+)$")
QQ_HEADER = re.compile(rf"^({DATE_TEXT})(?:\s+(.+))?$")


def field(row, names):
    for name in names:
        val = row.get(name)
        if isinstance(val, (str, int, float)) and str(val).strip():
            return str(val).strip()
    return ""


def parse_date(value):
    try:
        if re.fullmatch(r"\d{10}|\d{13}", value):
            seconds = int(value) / (1000 if len(value) == 13 else 1)
            return datetime.fromtimestamp(seconds, CST).replace(tzinfo=None)
        stamp = (
            value.replace("年", "-")
            .replace("月", "-")
            .replace("日", " ")
            .replace("/", "-")
            .strip()
        )
        stamp = " ".join(stamp.split())
        stamp = re.sub(r"^(\d{4})\.(\d{1,2})\.(\d{1,2})", r"\1-\2-\3", stamp)
        stamp = re.sub(
            r"^(\d{4})-(\d{1,2})-(\d{1,2})",
            lambda m: f"{m[1]}-{int(m[2]):02}-{int(m[3]):02}",
            stamp,
        )
        moment = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
        return moment.astimezone(CST).replace(tzinfo=None) if moment.tzinfo else moment
    except (ValueError, OverflowError, OSError):
        return None


def text_rows(source):
    current = None
    for line in source.splitlines():
        line = line.strip()
        if match := PIPE.fullmatch(line):
            if current:
                yield current
                current = None
            yield dict(zip(("time", "sender", "text"), match.groups()))
        elif match := QQ_HEADER.fullmatch(line):
            if current:
                yield current
            current = {"time": match[1], "sender": match[2] or "", "text": []}
        elif line and current:
            if not current["sender"]:
                sender, sep, text = line.replace("：", ":", 1).partition(":")
                if not sep:
                    continue
                current["sender"] = sender
                line = text.strip()
            current["text"].append(line)
    if current:
        yield current


def messages(source):
    if source.startswith(("{", "[")):
        try:
            obj = json.loads(source)
        except json.JSONDecodeError:
            obj = (json.loads(line) for line in source.splitlines() if line.strip())
        if isinstance(obj, dict):
            obj = obj.get("messages", obj.get("data", [obj]))
        if not hasattr(obj, "__iter__") or isinstance(obj, (dict, str)):
            raise ValueError("invalid messages")
        return obj
    header = source.partition("\n")[0]
    for delimiter in (",", "\t"):
        if delimiter in header:
            reader = csv.DictReader(io.StringIO(source), delimiter=delimiter)
            if set(reader.fieldnames or ()).intersection(TIME):
                return reader
    return text_rows(source)
