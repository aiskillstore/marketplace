#!/usr/bin/env python3
"""Read-only comparison of application documents. Do not print paragraph contents."""
import difflib
import posixpath
import re
from pathlib import Path
import unicodedata
import xml.etree.ElementTree as ET
from zipfile import BadZipFile, ZipFile

from _language import Parser, configure, tr


if __name__ == "__main__":
    configure()


PATENT = re.compile(r"(?<![A-Z0-9])CN\s*([0-9]{8,12})\s*[ABCUY]\d?", re.I)
GPA = re.compile(r"\b(?:C?GPA)\s*(?:为|是|of|[:：=])?\s*([0-9]{1,3}(?:\.\d+)?(?:\s*/\s*\d+(?:\.\d+)?)?)", re.I)
LABEL = re.compile(r"^(?:slide\s*#?\s*|第\s*)?(\d{1,3})(?:\s*页|\s|[.、:：])", re.I)


def clean(s):
    return ' '.join(unicodedata.normalize('NFKC', s).split())


def paragraphs(root):
    result = []
    for p in root.findall(".//{*}p"):
        line = "".join((node.text or "") if node.tag.endswith("}t") else " "
                       for node in p.iter() if node.tag.endswith(("}t", "}tab", "}br")))
        if clean(line):
            result.append(clean(line))
    return result


def read(path):
    kind = path.suffix.lower()
    if kind in (".txt", ".md"):
        return [clean(s) for s in path.read_text(encoding="utf-8-sig").splitlines() if s.strip()], []
    if kind not in (".pptx", ".docx"):
        raise ValueError(tr("请用 DOCX、PPTX 或 UTF-8 纯文本", "Use DOCX, PPTX or UTF-8 plain text"))
    flags = []
    with ZipFile(path) as z:
        def xml(name):
            if z.getinfo(name).file_size > 32_000_000:
                raise ValueError(tr("XML 过大，请分段核对", "XML is too large. Check smaller sections."))
            return ET.fromstring(z.read(name))
        if kind == ".docx":
            doc = xml("word/document.xml")
            if any(e.tag.endswith(("}del", "}ins", "}moveFrom", "}moveTo")) for e in doc.iter()):
                flags.append(tr("正文有未决修订", "Unresolved tracked changes in the body"))
            if "word/comments.xml" in z.namelist() and xml("word/comments.xml").find(".//{*}comment") is not None:
                flags.append(tr("含批注", "Contains comments"))
            parts = paragraphs(doc)
        else:
            rels = {n.get("Id"):n.get("Target") for n in xml("ppt/_rels/presentation.xml.rels")
                    if n.get("Type", "").endswith("/slide") and n.get("TargetMode") != "External"}
            parts = []
            for slide in xml("ppt/presentation.xml").findall("./{*}sldIdLst/{*}sldId"):
                key = next((value for attr, value in slide.attrib.items() if attr.endswith("}id")), "")
                name = posixpath.normpath(posixpath.join("ppt", rels[key])).lstrip("/")
                root = xml(name)
                if root.get("show") in ("0", "false"):
                    flags.append(tr(f"第 {len(parts)+1} 页为隐藏页", f"Slide {len(parts)+1} is hidden"))
                lines = paragraphs(root)
                if not lines:
                    flags.append(tr(
                        f"第 {len(parts)+1} 页无可读文字，需目视核对",
                        f"Slide {len(parts)+1} has no readable text. Inspect it visually.",
                    ))
                parts.append("\n".join(lines))
    return parts, flags


def ids(lines):
    return set(PATENT.findall("\n".join(lines)))


def tag(path, lines):
    print(tr(f"{path.name}  共 {len(lines)} ", f"{path.name}  {len(lines)} ") + (tr("页", "slides") if path.suffix.lower()==".pptx" else tr("段或行", "paragraphs or lines"))
          + tr(
              f"，识别到 {len(ids(lines))} 个不同的 CN 文献数字编号",
              f", {len(ids(lines))} distinct CN patent document numbers",
          ))


def compare(old, new, slides, allowed, issues):
    lost = ids(old) - ids(new)
    if lost:
        issues.append(tr(
            f"缺少旧版中的 {len(lost)} 个 CN 文献编号，请区分删项与编号格式改变",
            f"Missing {len(lost)} CN patent numbers. Check omitted items and changes in formatting.",
        ))
    if slides:
        if len(old) != len(new):
            issues.append(tr(
                f"幻灯片页数变化 {len(old)} → {len(new)}",
                f"Slide count changed from {len(old)} to {len(new)}",
            ))
        changed = {i for i,(a,b) in enumerate(zip(old,new),1) if a != b}
        print(tr("文字发生变化的对应页", "Slides with text changes"), sorted(changed))
        if allowed is not None:
            if any(i<1 or i>len(old) for i in allowed):
                raise ValueError(tr(
                    "指定的允许修改页超出原页码",
                    "Allowed slide numbers fall outside the original range",
                ))
            if changed - allowed:
                issues.append(tr(
                    f"超出允许范围的文字改动 {sorted(changed - allowed)}",
                    f"Text changes outside allowed slides {sorted(changed - allowed)}",
                ))
    else:
        deltas=[(a+1, b, c+1, d) for kind,a,b,c,d in
                difflib.SequenceMatcher(a=old,b=new,autojunk=False).get_opcodes() if kind != "equal"]
        def span(a,b):
            return ("∅" if a>b else str(a) if a==b else f"{a}–{b}")
        print(tr(
            "旧 → 新的非空段落或行（含移动）",
            "Original → current nonempty paragraphs or lines, including moves",
        ), tr("、", ", ").join(
            f"{span(a,b)} → {span(c,d)}" for a,b,c,d in deltas[:20]) or tr("未检出文字差异", "No text differences found"))
        if len(deltas)>20:
            print(tr(f"共 {len(deltas)} 处，仅列前 20 处", f"Showing the first 20 of {len(deltas)} differences"))


def run(args):
    primary = args.files[0]
    slides = primary.suffix.lower()==".pptx"
    if args.allow_slides is not None and not (slides and args.base):
        raise ValueError(tr("--allow-slides 需要 PPTX 与 --base", "--allow-slides requires PPTX and --base"))
    if args.script and not slides:
        raise ValueError(tr("--script 用于对照 PPTX 的讲稿", "--script requires a PPTX presentation"))
    issues, values = [], {}
    files = args.files + ([args.script] if args.script else [])
    content = {}
    for path in files:
        parts, flags = read(path)
        content[path] = parts
        tag(path, parts)
        issues.extend(f"{path.name}  {f}" for f in flags)
        full = clean(" ".join(parts)).casefold()
        if not full:
            issues.append(tr(f"{path.name} 未读到正文", f"{path.name} has no readable body text"))
        for value in GPA.findall(full):
            values.setdefault(value.replace(" ",""), set()).add(path.name)
        for needle in args.keep:
            if clean(needle).casefold() not in full:
                issues.append(tr(
                    f"{path.name} 未找到要求保留的词 {needle!r}",
                    f"{path.name} is missing required phrase {needle!r}",
                ))
        for needle in args.avoid:
            if clean(needle).casefold() in full:
                issues.append(tr(
                    f"{path.name} 出现需复查的词 {needle!r}",
                    f"{path.name} contains flagged phrase {needle!r}",
                ))
    if len(values)>1:
        issues.append(tr(
            "GPA 写法或数值不一致，需对照原件和量表。涉及 ",
            "GPA formats or values differ. Check the originals and scales in ",
        ) +
                      tr("、", ", ").join(sorted(set().union(*values.values()))))
    if args.base:
        if args.base.suffix.lower()!=primary.suffix.lower():
            raise ValueError(tr(
                "底稿须与第一个文件类型相同",
                "The base file must have the same type as the first document",
            ))
        old, _ = read(args.base)
        print(tr("对照底稿", "Original"),end="  ")
        tag(args.base,old)
        allowed = set(map(int,args.allow_slides.split(","))) if args.allow_slides is not None else None
        compare(old,content[primary],slides,allowed,issues)
    if args.script:
        found=[int(m.group(1)) for line in content[args.script] if (m:=LABEL.match(line.lstrip("# ")))]
        if found != list(range(1,len(content[primary])+1)):
            issues.append(tr(
                f"讲稿页码需核实，读到 {found[:100]}",
                f"Verify script page numbers. Found {found[:100]}",
            ))
        else:
            print(tr(
                f"讲稿页码与 {len(found)} 张幻灯片顺序一致，仍需核对逐页内容",
                f"Script order matches all {len(found)} slides. Check the content of each slide.",
            ))
    for issue in issues:
        print(tr("注意  ", "Review  ")+issue)
    print(tr(
        "仅读取正文文字。编号不能证明授权或数量，版式、图、备注、页眉页脚和实际含义需人工核对。",
        "Body text only. Identifiers cannot establish grants or totals. Inspect layout, figures, notes, headers, footers and meaning separately.",
    ))
    return int(bool(issues))


if __name__ == "__main__":
    parser = Parser(description=tr("只读比较申请材料，默认不打印正文。", __doc__))
    parser.add_argument("files", nargs="+", type=Path, help=tr(
        "首个文件为当前稿，其余为需同步核实的文件",
        "Current file first, followed by other files to check",
    ))
    parser.add_argument("--base", type=Path, help=tr("比较第一份材料与原底稿", "Compare the first file against its original"))
    parser.add_argument("--keep", action="append",default=[],help=tr(
        "各当前材料均须有的短语，可重复",
        "Phrase required in each current file, repeatable",
    ))
    parser.add_argument("--avoid", action="append",default=[],help=tr(
        "各当前材料需复查的短语，可重复",
        "Phrase to flag in each current file, repeatable",
    ))
    parser.add_argument("--allow-slides",help=tr(
        "获准修改文字的页码，逗号分隔",
        "Slide numbers allowed to change, separated by commas",
    ))
    parser.add_argument("--script",type=Path,help=tr("检查逐页讲稿页号顺序", "Check the order of slide numbers in the script"))
    try:
        raise SystemExit(run(parser.parse_args()))
    except (ET.ParseError, BadZipFile, ValueError, OSError, KeyError, RuntimeError) as err:
        parser.error(str(err))
