#!/usr/bin/env python3
"""解析 Conventional Commits 文本，生成 Keep a Changelog 分组草稿。

只读、零第三方依赖、不联网、不调用 git 写操作。
输入每行支持: <hash>\t<subject>[\t<body>] 或纯 subject 文本。
"""
import argparse
import json
import re
import sys

HEADER = re.compile(r"^(?P<type>[a-zA-Z]+)(?P<scope>\([^)]*\))?(?P<bang>!)?:\s*(?P<subject>.+)$")
BREAKING = re.compile(r"(?i)BREAKING[ -]CHANGE\s*:\s*(.+)")

GROUPS = [
    ("breaking", "破坏性变更"),
    ("feat", "新增"),
    ("fix", "修复"),
    ("perf", "性能优化"),
    ("refactor", "重构与内部改进"),
    ("docs", "文档"),
    ("build", "构建与依赖"),
    ("chore", "维护"),
    ("test", "测试"),
    ("other", "未归类提交"),
]
LABELS = dict(GROUPS)


def parse_line(line):
    parts = line.rstrip("\n").split("\t")
    sha = ""
    if len(parts) >= 2 and re.fullmatch(r"[0-9a-fA-F]{4,40}", parts[0].strip()):
        sha = parts[0].strip()
        subject = parts[1].strip()
        body = " ".join(p.strip() for p in parts[2:])
    else:
        subject = parts[0].strip()
        body = ""
    if not subject or subject.startswith("Merge ") or subject.startswith("Revert "):
        return None
    m = HEADER.match(subject)
    if m:
        ctype = m.group("type").lower()
        scope = (m.group("scope") or "").strip("()")
        bang = bool(m.group("bang"))
        desc = m.group("subject").strip()
    else:
        ctype, scope, bang, desc = "other", "", False, subject
    breaking_notes = BREAKING.findall(body)
    if bang:
        breaking_notes.insert(0, desc)
    return {
        "sha": sha, "type": ctype, "scope": scope, "bang": bang,
        "description": desc, "breaking_notes": breaking_notes,
        "group": "breaking" if breaking_notes else (ctype if ctype in LABELS else "other"),
    }


def render(commits, version, date):
    grouped = {key: [] for key, _ in GROUPS}
    for c in commits:
        grouped[c["group"]].append(c)
    lines = [f"## [{version}] - {date}", ""]
    if not commits:
        lines.append("本次区间未解析到有效提交，请检查提交范围或提交信息格式。")
        return "\n".join(lines)
    for key, label in GROUPS:
        items = grouped[key]
        if not items:
            continue
        lines.append(f"### {label}")
        lines.append("")
        for c in items:
            prefix = f"**{c['scope']}**: " if c["scope"] else ""
            suffix = f" (`{c['sha']}`)" if c["sha"] else ""
            text = c["description"] if key == "breaking" else prefix + c["description"]
            lines.append(f"- {text}{suffix}")
            if key == "breaking" and c["description"] not in c["breaking_notes"]:
                lines.append(f"  - 来源提交：{c['description']}")
        lines.append("")
    lines.append("> 提示：以上为自动分组草稿，发布前需对照 diff 核实影响面并补充破坏性变更的迁移步骤。")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser(description="从 Conventional Commits 生成 CHANGELOG 草稿")
    ap.add_argument("--from-file", help="提交文本文件；不传则从 stdin 读取")
    ap.add_argument("--version", default="Unreleased", help="版本号，如 1.3.0")
    ap.add_argument("--date", default="", help="发布日期 YYYY-MM-DD")
    ap.add_argument("--format", choices=["markdown", "json"], default="markdown")
    args = ap.parse_args()
    if args.from_file:
        with open(args.from_file, "r", encoding="utf-8", errors="replace") as fh:
            raw = fh.read()
    else:
        raw = sys.stdin.read()
    commits = [c for line in raw.splitlines() if (c := parse_line(line))]
    if args.format == "json":
        print(json.dumps({"version": args.version, "date": args.date, "count": len(commits), "commits": commits},
                         ensure_ascii=False, indent=2))
    else:
        print(render(commits, args.version, args.date))
    return 0


if __name__ == "__main__":
    sys.exit(main())
