#!/usr/bin/env python3
"""Local checks for applicant-selected facts and bracketed bibliography entries."""
import argparse
from pathlib import Path
import re
import sys
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile

from review_materials import clean, read

from _language import Parser, configure, tr


if __name__ == "__main__":
    configure()


BREAK = re.compile(r"(?<=[。！？!?])|(?<=\.)\s+(?=[A-Z\u4e00-\u9fff])")
CITES = re.compile(r"\[(\d{1,3}(?:\s*[,，–-]\s*\d{1,3})*)\]")
ENTRY = re.compile(r"^\s*\[(\d{1,3})\]\s*")
HEADER = re.compile(r"^(?:\d+\.?\s*)?(?:references|bibliography|参考文献)\s*[:：]?$", re.I)


def citations(lines):
    issues, keys, used = [], [], set()
    in_list = False
    for index, line in enumerate(lines, 1):
        if HEADER.fullmatch(line.lstrip("# ")):
            in_list = True
            continue
        entry = ENTRY.match(line)
        if in_list:
            if entry:
                keys.append(int(entry[1]))
            continue
        for raw in CITES.findall(line):
            for group in re.split("[,，]", raw):
                span = list(map(int, re.split("[-–]", group)))
                if span[-1] < span[0] or span[0] == 0:
                    issues.append(tr(
                        f"第 {index} 段引文编号范围待核",
                        f"Check the citation range in paragraph {index}",
                    ))
                else:
                    used.update(range(span[0], span[-1]+1))
    if not keys:
        return issues + [tr(
            "未识别编号书目。请核对参考文献标题、编号和引用格式",
            "No numbered bibliography found. Check the heading, numbering and citation style.",
        )]
    if keys != list(range(1, len(keys)+1)):
        issues.append(tr(
            "书目编号不从 1 依次递增或有重复",
            "Bibliography numbers must begin at 1 with no gaps or duplicates",
        ))
    if used-set(keys):
        issues.append(tr(
            f"正文引用缺少书目 {sorted(used-set(keys))}",
            f"Citations without bibliography entries {sorted(used-set(keys))}",
        ))
    if set(keys)-used:
        issues.append(tr(
            f"未检出正文引用 {sorted(set(keys)-used)}",
            f"Bibliography entries without citations {sorted(set(keys)-used)}",
        ))
    return issues


def fragments(value):
    terms = [clean(x).casefold() for x in value.split("|")]
    if len(terms)<2 or not all(terms):
        raise argparse.ArgumentTypeError(tr(
            "至少两个非空片段，以 | 分隔",
            "Supply at least two nonempty fragments separated by |",
        ))
    return terms


def contains(line, term):
    if re.fullmatch(r"[+−-]?\d+(?:\.\d+)?[%‰]?", term):
        prefix = r"(?<![\d.+−-])"
        suffix = r"(?!\d|\.\d|\s*[%‰])"
        return re.search(prefix + re.escape(term) + suffix, line) is not None
    return term in line


def matches(lines, terms):
    places = []
    for i, line in enumerate(lines,1):
        if HEADER.fullmatch(line.lstrip("# ")):
            break
        for part in BREAK.split(line):
            if all(contains(part.casefold(), s) for s in terms):
                places.append(i)
                break
    return places


def main():
    ap=Parser(description=tr("核对 RP 和 CV 中的指定事实与编号引文。", __doc__))
    ap.add_argument("--rp", type=Path, help=tr("研究计划", "Research proposal"))
    ap.add_argument("--cv", type=Path, help=tr("学术简历", "Academic CV"))
    ap.add_argument("--numeric-refs", action="store_true",
                    help=tr("核对编号引文和书目", "Check numbered citations and bibliography entries"))
    ap.add_argument("--same-sentence", action="append", type=fragments, default=[],
                    help=tr("同句片段，以 | 分隔，可重复", "Fragments separated by | in one sentence, repeatable"))
    args=ap.parse_args()
    if not args.rp and not args.cv:
        ap.error(tr("至少提供一份材料", "Provide at least one document"))
    if args.numeric_refs and not args.rp:
        ap.error(tr("编号核查需要 --rp", "--numeric-refs requires --rp"))
    issues=[]
    for label,path in (("RP",args.rp),("CV",args.cv)):
        if not path:
            continue
        if path.suffix.lower() not in (".docx",".md",".txt"):
            ap.error(tr("支持 DOCX、TXT 或 Markdown", "Supported files include DOCX, TXT and Markdown"))
        try:
            data,flags=read(path)
        except (ParseError, BadZipFile, ValueError, OSError, KeyError, RuntimeError) as exc:
            ap.error(str(exc))
        print(label,path.name,len(data),tr("个非空段落或行", "nonempty paragraphs or lines"))
        if not data:
            issues.append(label+tr(" 未读到正文", " has no readable text"))
        issues.extend(label+" "+f for f in flags)
        if label=="RP" and args.numeric_refs:
            issues.extend("RP "+f for f in citations(data))
        for n,terms in enumerate(args.same_sentence,1):
            found=matches(data,terms)
            if found:
                print(tr(
                    f"{label} 第 {n} 组在 {found} 同句出现",
                    f"{label} group {n} appears in the same sentence at {found}",
                ))
            else:
                issues.append(tr(
                    f"{label} 第 {n} 组未在同句找到，复查指标口径、数字或拆句",
                    f"{label} group {n} was not found in one sentence. Check definitions, values or sentence breaks.",
                ))
    for message in issues:
        print(tr("待核", "Review"),message)
    print(tr(
        "仅核对字面线索。应对照原文和表注核实每项事实。",
        "These checks match text only. Verify facts against the original source and table notes.",
    ))
    return int(bool(issues))


if __name__=="__main__":
    sys.exit(main())
