#!/usr/bin/env python3
"""Estimate application text counts and flag likely editing residue, locally."""
import re
import sys
import unicodedata
from pathlib import Path

from _language import Parser, configure, tr


if __name__ == "__main__":
    configure()


MARKS = re.compile(
    r"\b(?:TODO|FIXME|TBD|XXX+|INSERT HERE)\b|待(?:核实|补充|填写|替换|确认|填入)|"
    r"\{\{[^{}\n]{1,100}\}\}|\[\[[^\]\n]{1,100}\]\]|"
    r"(?:\[|【|<)(?:待|请填|学校|校名|导师|专业|姓名|项目名|日期|机构|院校|"
    r"insert|your\b|program(?:me)?\b|lab\b|university\b|school\b|college\b|"
    r"prof(?:essor)?\b|name\b|department\b|faculty\b|date\b|city\b|X+\b)[^\]】>\n]{0,90}(?:\]|】|>)",
    re.I,
)
UNITS = {"words": tr("空白分词", "Words separated by whitespace"), "chars": tr("字符（含空白）", "Characters including spaces"), "compact": tr("字符（不含空白）", "Characters excluding spaces"),
         "utf16": tr("UTF-16 代码单元", "UTF-16 code units"), "bytes": "UTF-8 bytes"}


def measure(text):
    return {"words": len(text.split()), "chars": len(text),
            "compact": sum(not c.isspace() for c in text),
            "utf16": len(text.encode("utf-16-le")) // 2, "bytes": len(text.encode("utf-8"))}


def findings(text, avoid):
    for i, line in enumerate(text.splitlines(), 1):
        if MARKS.search(line):
            yield tr(f"第 {i} 行可能有占位符", f"Possible placeholder on line {i}")
    normalized = " ".join(unicodedata.normalize("NFKC", text).casefold().split())
    for name in avoid:
        key = " ".join(unicodedata.normalize("NFKC", name).casefold().split())
        if not key:
            continue
        left = r"(?<![a-z0-9])" if key[0] in "abcdefghijklmnopqrstuvwxyz0123456789" else ""
        right = r"(?![a-z0-9])" if key[-1] in "abcdefghijklmnopqrstuvwxyz0123456789" else ""
        if re.search(left + re.escape(key) + right, normalized):
            yield tr(f"出现需复查的名称 {name!r}，请判断是否误用", f"Check whether the name {name!r} belongs in this draft")


def main():
    parser = Parser(description=tr("本地估算文书长度并检查残留占位符和指定名称。", __doc__))
    parser.add_argument("file", type=Path, help=tr("拟粘贴的 UTF-8 纯文本", "UTF-8 plain text intended for the portal"))
    for unit, label in UNITS.items():
        parser.add_argument("--" + unit, type=int, help=label + tr("上限", " maximum"))
    parser.add_argument("--min-words", type=int, default=0, help=tr("最低词数", "Minimum word count"))
    parser.add_argument("--item-words", type=int, help=tr("每条最多词数，一条一行", "Maximum words per item, one item per line"))
    parser.add_argument("--max-items", type=int, help=tr("最多条目数，一条一行", "Maximum number of items, one per line"))
    parser.add_argument("--avoid", action="append", default=[], help=tr("需复查的名称，可重复传入", "Name to flag, repeat for additional names"))
    args = parser.parse_args()
    try:
        text = args.file.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError) as exc:
        parser.error(str(exc))
    issues = list(findings(text, args.avoid))
    if not text.strip():
        issues.append(tr("正文为空", "Empty text"))
    if args.min_words < 0 or (args.words is not None and args.min_words > args.words):
        parser.error(tr("词数上下限无效", "Invalid word count range"))
    counts = measure(text)
    if args.item_words is not None or args.max_items is not None:
        if any(n is not None and n < 1 for n in (args.item_words, args.max_items)):
            parser.error(tr("每条上限和条目上限必须为正数", "Limits for item count and item length must be positive"))
        items = [re.sub(r"^(?:[-*•–]|\d+[.)、])\s+", "", s.strip())
                 for s in text.splitlines() if s.strip()]
        numbers = [len(item.split()) for item in items]
        counts["words"] = sum(numbers)
        print(tr("每行一条，词数不含列表标记  ", "Words per item excluding list markers  ") + str(numbers))
        if args.max_items and len(numbers) > args.max_items:
            issues.append(tr(
                f"共 {len(numbers)} 条，最多 {args.max_items} 条",
                f"{len(numbers)} items, maximum {args.max_items}",
            ))
        if args.item_words:
            for pos, n in enumerate(numbers, 1):
                if n > args.item_words:
                    issues.append(tr(
                        f"第 {pos} 条超出 {n - args.item_words} 词",
                        f"Item {pos} exceeds the word limit by {n - args.item_words}",
                    ))
    if counts["words"] < args.min_words:
        issues.append(tr(
            f"低于最低要求 {args.min_words - counts['words']} 词",
            f"Below the minimum word count by {args.min_words - counts['words']}",
        ))
    for unit, value in counts.items():
        cap = getattr(args, unit)
        if cap is not None and cap < 0:
            parser.error(tr("上限须为非负整数", "Maximum must be nonnegative"))
        print(f"{UNITS[unit]}  {value}" + (f" / {cap}" if cap is not None else ""))
        if cap is not None and value > cap:
            issues.append(tr(
                f"{UNITS[unit]}超出 {value - cap}",
                f"{UNITS[unit]} over the limit by {value - cap}",
            ))
    for issue in issues:
        print(tr("注意  ", "Review  ") + issue)
    print(tr(
        "换行统一为 LF，保留末尾换行。以上为本地估算，正式计数以目标系统为准。",
        "Line endings normalized to LF. A final newline counts. Verify these estimates in the actual portal.",
    ))
    return int(bool(issues))


if __name__ == "__main__":
    sys.exit(main())
