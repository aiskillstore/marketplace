#!/usr/bin/env python3
"""Validate a draft against constraints, blind-review leaks, ledger status, file size, heading sequence, style, and PDF pages."""
from __future__ import annotations

import argparse
import math
from urllib.parse import unquote
import json
import re
import sys
from pathlib import Path
from zipfile import BadZipFile, ZipFile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from audit_docx_layout import TOP_CN_HEAD_RE, SEC_NUM_RE, check_heading_issues
from docx_xml_utils import (
    NS, W, PLACEHOLDER_RE, audit_extra_parts, editable_parts, load_part, paragraph_text,
)
from pdf_utils import read_pdf_info
from review_checks import (
    check_facts, check_links, check_map, check_portal, check_reviews, check_rules,
    clean_strings, load_json, normalized, read_rows,
)

PENDING_RE = re.compile(
    r"\[待(?:核实|补充|填写)[^\]]*\]|【待(?:核实|补充|填写)[^】]*】|待补充|此处填写|在此填写|项目名称示例|【目标客户/场景】|(?<![a-zA-Z])XX\s*(?:%|％|天|万元)|(?<![a-zA-Z])N\s*(?:份|人)|TBD|TODO|(?<![A-Za-z])XXX(?![A-Za-z])",
    re.I,
)
AI_BUZZWORDS = [
    "赋能", "抓手", "闭环", "生态", "颠覆", "全方位", "多维度", "高质量发展", "新质生产力",
]
SUPERLATIVE_TERMS = [
    "国际领先", "国内首创", "全球首创", "世界领先", "填补空白", "唯一", "绝对领先",
]
TYPO_PATTERNS = [
    ("重复百分号", re.compile(r"%%|％％")),
    ("连续句号", re.compile(r"。{2,}")),
    ("连续逗号", re.compile(r"，{2,}")),
]
AI_DISCLAIMER_RE = re.compile(
    r"本文件由.{0,30}(?:生成|自动化)|作为\s*AI|人工智能助手|write-competition-application|"
    r"Skill\s*(?:演示|能力|自动化)|仅供参考.{0,12}不构成|演示(?:占位)?设定|"
    r"非真实实绩|不代表真实.{0,8}业绩|正式(?:参赛|申报|提交)前(?:须|必须)替换"
)


def check_core_metadata_nonempty(zf: ZipFile) -> list[str]:
    found: list[str] = []
    if "docProps/core.xml" in zf.namelist():
        try:
            root = load_part(zf, "docProps/core.xml")
            for elem in root.iter():
                tag = elem.tag.split("}")[-1]
                if tag in {"creator", "lastModifiedBy", "title"} and (elem.text or "").strip():
                    found.append(f"core.xml:{tag}={elem.text.strip()}")
        except Exception:
            pass
    if "docProps/app.xml" in zf.namelist():
        try:
            root = load_part(zf, "docProps/app.xml")
            for elem in root.iter():
                tag = elem.tag.split("}")[-1]
                if tag in {"Company", "Manager"} and (elem.text or "").strip():
                    found.append(f"app.xml:{tag}={elem.text.strip()}")
        except Exception:
            pass
    return found


def main() -> int:
    parser = argparse.ArgumentParser(description="检查申报书占位符、硬约束、文件体积、标题连续性、匿名禁用词、事实台账、AI腔与PDF页数")
    parser.add_argument("docx", type=Path)
    parser.add_argument("--workspace", type=Path, help="读取项目工作区的规则、事实、评审及网报记录")
    parser.add_argument("--final", action="store_true", help="要求当前版本完成全部复核，否则返回 2")
    parser.add_argument("--review-map", type=Path)
    parser.add_argument("--review-status", type=Path)
    parser.add_argument("--portal", type=Path)
    parser.add_argument("--brief", type=Path)
    parser.add_argument("--ledger", type=Path)
    parser.add_argument("--requirements", type=Path)
    parser.add_argument("--policy-alignment", type=Path, help="可选：政策符合性矩阵 CSV")
    parser.add_argument("--pdf", type=Path, help="用于页数、体积与 PDF 正文/元数据核验的渲染 PDF")
    parser.add_argument("--max-mb", type=float, help="覆盖 brief 的体积上限（按 1024² 字节计算）")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--visual-review", choices=("pending", "passed", "failed"), default="pending",
                        help="仅在已逐页人工/代理查看渲染稿后使用 passed")
    parser.add_argument("--no-style-check", action="store_true", help="跳过 AI 腔/夸大词与常见排版错漏提示")
    args = parser.parse_args()

    errors: list[str] = []
    warnings: list[str] = []
    metrics: dict = {}
    blockers = []
    inputs = {
        "brief": "project-brief.json", "requirements": "requirements-matrix.csv",
        "ledger": "evidence-ledger.json", "review_map": "review-map.csv",
        "review_status": "review-status.json", "portal": "06_compliance/portal-fields.json",
        "policy_alignment": "06_compliance/policy-alignment.csv",
    }
    if args.workspace:
        for attr, rel in inputs.items():
            target = args.workspace / rel
            if not getattr(args, attr) and target.is_file():
                setattr(args, attr, target)
    files = {k: getattr(args, k) for k in inputs if k != "review_status"}
    files.update(docx=args.docx, pdf=args.pdf)
    brief = load_json(args.brief, {})
    constraints = brief.get("constraints", {}) or {}
    for field in ("competition", "edition", "stage", "track"):
        if not str(brief.get(field) or "").strip():
            blockers.append(f"缺赛事信息 {field}")
    if type(brief.get("anonymous_review")) is not bool:
        blockers.append("实名或盲审要求尚未确定")
    for field in ("max_chars", "page_limit"):
        limit = constraints.get(field)
        if limit is not None and (type(limit) is not int or limit <= 0):
            errors.append(f"{field} 应为正整数或 null")
    if args.max_mb is None:
        args.max_mb = constraints.get("max_mb")
    if args.max_mb is not None:
        if type(args.max_mb) not in (float, int) or not math.isfinite(args.max_mb) or args.max_mb <= 0:
            raise ValueError("max_mb 应为正数或 null")
        metrics["max_mb"] = args.max_mb
    else:
        warnings.append("未指定文件大小上限，请核对各报送渠道")
    if args.report and args.review_status and args.report.resolve() == args.review_status.resolve():
        raise ValueError("报告路径不能覆盖输入文件")

    docx_mb = round(args.docx.stat().st_size / (1024 * 1024), 2)
    metrics["docx_size_mb"] = docx_mb
    if args.max_mb and args.docx.stat().st_size > args.max_mb * 1024 ** 2:
        errors.append(f"DOCX 体积 {docx_mb} MB 超过上限 {args.max_mb} MB")

    try:
        with ZipFile(args.docx) as zf:
            if zf.testzip() is not None:
                errors.append("DOCX 压缩包损坏")
            names = zf.namelist()
            paragraphs = []
            body_nonempty = False
            headings = []
            for part in editable_parts(names):
                root = load_part(zf, part)
                for p in root.xpath(".//w:p", namespaces=NS):
                    text = paragraph_text(p).strip()
                    if text:
                        paragraphs.append(text)
                        body_nonempty |= part == "word/document.xml"
                        if part == "word/document.xml" and not any(a.tag == W + "tc" for a in p.iterancestors()):
                            if len(text) <= 45 and (TOP_CN_HEAD_RE.match(text) or SEC_NUM_RE.match(text)):
                                if not re.match(r"^\d+\.\d+\s*(?:万|亿|元|%|％|kW|MW|kg|g|m|cm|L|个|台|人|倍|年|月)", text):
                                    headings.append(text)
    except (BadZipFile, OSError) as exc:
        raise SystemExit(f"无法读取 DOCX：{exc}") from exc

    if "word/document.xml" not in names or not body_nonempty:
        errors.append("缺少 Word 主文档或可读取正文")
    full_text = "\n".join(paragraphs)
    compact_text = re.sub(r"\s+", "", full_text)
    metrics["non_whitespace_characters"] = len(compact_text)
    metrics["nonempty_paragraphs"] = len(paragraphs)

    hd_audit = check_heading_issues(headings)
    warnings.extend(hd_audit["issues"])
    metrics["heading_audit"] = hd_audit

    placeholders = sorted({m.group(0) for m in PLACEHOLDER_RE.finditer(full_text)})
    if placeholders:
        errors.append(f"存在未替换占位符：{', '.join(placeholders[:20])}")

    pending = sorted({m.group(0) for m in PENDING_RE.finditer(full_text)})
    if pending:
        errors.append(f"存在待补标记：{', '.join(pending[:20])}")

    forbidden = clean_strings(constraints, "forbidden_terms")
    anonymous = brief.get("anonymous_review") is True
    if anonymous and not forbidden:
        blockers.append("盲审禁用词为空，请登记校名、成员、导师及易识别简称")
    for term in forbidden:
        if normalized(term) in normalized(full_text):
            errors.append(f"正文发现禁用词：{term}")

    with ZipFile(args.docx) as zf:
        parts = set(audit_extra_parts(names))
        if anonymous:
            parts.update(n for n in names if n.endswith((".xml", ".rels")))
            if check_core_metadata_nonempty(zf):
                warnings.append("盲审文档属性非空，复核作者、单位和标题")
            if any(n.startswith("word/embeddings/") for n in names):
                warnings.append("有嵌入对象，需单独检查其内容与属性")
        for part in sorted(parts):
            try:
                root = load_part(zf, part)
                body = normalized("".join(root.itertext()))
                attrs = "\n".join(normalized(unquote(v)) for el in root.iter() for v in el.attrib.values())
            except Exception as exc:
                blockers.append(f"无法核查 {part}：{exc}")
                continue
            for term in forbidden:
                if normalized(term) in attrs or normalized(term) in body:
                    errors.append(f"{part} 含禁用词：{term}")
        if anonymous:
            filenames = names + [p.name for p in (args.docx, args.pdf) if p]
            for name in filenames:
                if any(normalized(term) in normalized(unquote(name)) for term in forbidden):
                    errors.append(f"文件名有身份线索：{name}")

    for term in clean_strings(constraints, "required_terms"):
        if term not in full_text:
            errors.append(f"缺少要求出现的关键词/内容：{term}")

    max_chars = constraints.get("max_chars")
    if isinstance(max_chars, int) and max_chars > 0:
        metrics["max_chars"] = max_chars
        if metrics["non_whitespace_characters"] > max_chars:
            errors.append(f"非空白字符数 {metrics['non_whitespace_characters']} 超过上限 {max_chars}（统计口径需再与官方核对）")

    page_limit = constraints.get("page_limit")
    if args.pdf:
        if not args.pdf.exists():
            errors.append(f"指定 PDF 不存在：{args.pdf}")
        else:
            pdf_mb = round(args.pdf.stat().st_size / (1024 * 1024), 2)
            metrics["pdf_size_mb"] = pdf_mb
            if args.max_mb and args.pdf.stat().st_size > args.max_mb * 1024 ** 2:
                errors.append(f"PDF 体积 {pdf_mb} MB 超过上限 {args.max_mb} MB")
            try:
                pdf_info = read_pdf_info(args.pdf)
                pages = pdf_info["page_count"]
                if not pages:
                    errors.append("PDF 无有效页面")
                if any(not p.strip() for p in pdf_info["pages_text"]):
                    warnings.append("PDF 含无文字层页面，请逐页检查空白与图内身份信息")
                metrics["pdf_pages"] = pages
                metrics["pdf_backend"] = pdf_info["backend"]
                pdf_meta_text = "\n".join(str(v) for v in (pdf_info["metadata"] or {}).values())
                pdf_body_text = "\n".join(pdf_info["pages_text"])
                for term in forbidden:
                    if normalized(term) in normalized(pdf_meta_text):
                        errors.append(f"PDF 元数据中发现禁用或匿名暴露词：{term}")
                    if normalized(term) in normalized(pdf_body_text):
                        errors.append(f"PDF 正文中发现禁用或匿名暴露词：{term}")
                if isinstance(page_limit, (int, float)) and page_limit > 0 and pages > page_limit:
                    errors.append(f"渲染页数 {pages} 超过上限 {page_limit}")
            except Exception as exc:
                errors.append(f"PDF 读取失败：{exc}")
    elif isinstance(page_limit, (int, float)) and page_limit > 0:
        warnings.append(f"设有页数上限 {page_limit}，但未提供渲染 PDF，页数尚未核验。")

    if not args.no_style_check:
        buzz_hits = {w: full_text.count(w) for w in AI_BUZZWORDS if full_text.count(w) > 0}
        total_buzz = sum(buzz_hits.values())
        metrics["style_buzzword_counts"] = buzz_hits
        if total_buzz >= 4 or any(c >= 3 for c in buzz_hits.values()):
            detail = "、".join(f"{w}({c})" for w, c in sorted(buzz_hits.items(), key=lambda kv: -kv[1]))
            warnings.append(f"高频模板/AI 腔词汇提示（共 {total_buzz} 次，建议改写为具体机制与证据）：{detail}")

        sup_hits = {w: full_text.count(w) for w in SUPERLATIVE_TERMS if full_text.count(w) > 0}
        if sup_hits:
            detail = "、".join(f"{w}({c})" for w, c in sup_hits.items())
            warnings.append(f"存在高风险绝对化/自评表述（须有查新/权威报告支撑，否则改写）：{detail}")

        for label, pat in TYPO_PATTERNS:
            hits = pat.findall(full_text)
            if hits:
                warnings.append(f"发现疑似排版错漏（{label}，共 {len(hits)} 处）。")

        disclaimer_hits = sorted(set(AI_DISCLAIMER_RE.findall(full_text)))
        metrics["ai_disclaimer_hits"] = disclaimer_hits
        if disclaimer_hits:
            warnings.append(
                "正稿中检测到 AI/工具元说明或免责性表述（按规则保留真实 AI 披露，移除无关工具说明）："
                + "；".join(disclaimer_hits[:6])
            )

    statuses = check_facts(args.ledger, errors, warnings, blockers, metrics, files)
    if args.report and any(p and args.report.resolve() == p.resolve() for p in files.values()):
        raise ValueError("报告路径不能覆盖输入或证据文件")
    check_rules(args.requirements, errors, blockers, metrics)
    check_map(args.review_map, statuses, errors, blockers, metrics)
    check_portal(args.portal, forbidden, PENDING_RE, errors, metrics)
    policies = read_rows(args.policy_alignment, "id evidence_ids")
    metrics["policy_alignment_rows"] = len(policies)
    for row in policies:
        check_links(row, statuses, errors, f"政策 {row['id']}")
    if not args.pdf:
        blockers.append("缺本版渲染 PDF，无法验收分页")
    check_reviews(args.review_status, files, errors, blockers, metrics)

    if args.visual_review == "failed":
        errors.append("逐页视觉验收标记为 failed。")
    elif args.visual_review == "pending":
        blockers.append("尚未确认逐页视觉验收；自动检查通过也不能据此称为可提交终稿。")

    result = {
        "docx": str(args.docx.resolve()),
        "passed": not errors,
        "visual_review": args.visual_review,
        "submission_ready": not errors and not blockers,
        "submission_blockers": blockers,
        "errors": errors,
        "warnings": warnings,
        "metrics": metrics,
        "note": "passed 仅表示自动检查通过；submission_ready 表示提供的记录及版本复核齐备，不保证事实、资格或评审结果。",
    }
    rendered = json.dumps(result, ensure_ascii=False, indent=2)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if result["submission_ready" if args.final else "passed"] else 2


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, TypeError, AttributeError, KeyError) as exc:
        print(f"检查未完成，请修正输入：{exc}", file=sys.stderr)
        raise SystemExit(2)
