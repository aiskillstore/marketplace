#!/usr/bin/env python3
"""Audit DOCX/PDF typography, layout hygiene, heading sequence, file size, and metadata.

Checks empirically observed failure modes from real student competition drafts:
- Over-limit file size (> 20 MB upload cap) and bloated embedded media
- Dangerous print margins (< 1.2 cm)
- Mixed font soup (>= 3 eastAsia fonts in body runs) and erratic sizes
- Missing table protection (tblHeader / cantSplit) and missing heading keepNext
- Heading numbering gaps (e.g., 4.4 -> 4.6), duplicate headings, mixed punctuation
- Hardcoded stale TOC lines (e.g., '一、背景\t3' or '...... 12')
- Non-empty author/editor metadata in docProps/core.xml
- Buzzword density, risky superlatives, and typo smells (%%, 。。, ，，)
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from zipfile import BadZipFile, ZipFile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from docx_xml_utils import NS, W, load_part
from pdf_utils import read_pdf_info

CN_NUM_MAP = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12, "十三": 13, "十四": 14, "十五": 15}
TOP_CN_HEAD_RE = re.compile(r"^([一二三四五六七八九十]{1,2})([、.．])\s*(.{1,36})$")
SEC_NUM_RE = re.compile(r"^(\d{1,2})\.(\d{1,2})(?!\.\d)(?:\s+|、|\.)(?=.*[\u4e00-\u9fff])(.{2,38})$")
TOC_STALE_RE = re.compile(r"(?:\.{3,}|…{2,})\s*\d+\s*$|\t\s*\d+\s*$")
BUZZWORDS = ["赋能", "抓手", "闭环", "生态", "颠覆", "全方位", "多维度", "高质量发展", "新质生产力"]
SUPERLATIVES = ["国际领先", "国内首创", "全球首创", "世界领先", "填补空白", "唯一", "绝对领先"]
TYPOS = [("重复百分号", re.compile(r"%%|％％")), ("连续句号", re.compile(r"。{2,}")), ("连续逗号", re.compile(r"，{2,}"))]


def check_heading_issues(headings: list[str]) -> dict:
    issues: list[str] = []
    # Duplicate headings (exclude very generic labels)
    counts = Counter(h.strip() for h in headings if len(h.strip()) >= 3)
    dups = sorted((h, c) for h, c in counts.items() if c >= 2 and not re.match(r"^(?:摘要|目录|附录|备注)", h))
    if dups:
        issues.append("疑似重复标题：" + "；".join(f"{h}(×{c})" for h, c in dups[:8]))

    # Mixed punctuation among top-level CN headings
    puncts = set()
    trailing_colon = []
    for h in headings:
        m = TOP_CN_HEAD_RE.match(h)
        if m:
            puncts.add(m.group(2))
            if h.endswith(("：", ":")):
                trailing_colon.append(h)
    if len(puncts) > 1:
        issues.append(f"一级中文标题序号标点不统一（同时出现：{', '.join(sorted(puncts))}）")
    if trailing_colon:
        issues.append("一级标题末尾带多余冒号：" + "、".join(trailing_colon[:5]))

    # Numbering gaps in X.Y headings (e.g. 4.4 -> 4.6) & zero-indexed subheadings (e.g. 2.0 / 3.0)
    by_major: dict[int, list[int]] = {}
    zero_indexed: list[str] = []
    for h in headings:
        m = SEC_NUM_RE.match(h)
        if m:
            maj, mn = int(m.group(1)), int(m.group(2))
            if maj <= 20 and mn <= 30:
                if mn == 0:
                    zero_indexed.append(f"{maj}.0")
                if mn not in by_major.get(maj, []):
                    by_major.setdefault(maj, []).append(mn)
    if zero_indexed:
        issues.append("检测到零起始二级编号（建议改从 .1 开始）：" + "、".join(sorted(set(zero_indexed))[:6]))
    gaps = []
    for maj, minors in sorted(by_major.items()):
        ordered = sorted(minors)
        if len(ordered) >= 2:
            expected = list(range(ordered[0], ordered[-1] + 1))
            missing = [f"{maj}.{x}" for x in expected if x not in ordered]
            if missing:
                gaps.extend(missing)
    if gaps:
        issues.append("疑似跳过二级标题编号：" + "、".join(gaps[:10]))

    return {"duplicate_headings": dups[:10], "numbering_gaps": gaps[:10], "issues": issues}


def picture_quality(zf, root, warnings):
    """Estimate effective print density for Word body drawings at placed size."""
    from io import BytesIO
    import posixpath
    from PIL import Image

    rels = "word/_rels/document.xml.rels"
    if rels not in zf.namelist():
        return []
    targets = {r.get("Id"): posixpath.normpath(posixpath.join("word", r.get("Target"))).lstrip("/")
               for r in load_part(zf, rels) if r.get("TargetMode") != "External" and r.get("Target")}
    metrics = []
    for i, drawing in enumerate(root.iter(W + "drawing"), 1):
        blips = drawing.xpath('.//*[local-name()="blip"]/@*[local-name()="embed"]')
        size = drawing.xpath('.//*[local-name()="extent"]')
        if not blips or not size:
            continue
        try:
            name = targets[blips[0]]
            with Image.open(BytesIO(zf.read(name))) as img:
                w, h = img.size
            cx, cy = (int(size[0].get(k)) for k in ("cx", "cy"))
            crop = drawing.xpath('.//*[local-name()="srcRect"]')
            if crop:
                w *= 1 - sum(int(crop[0].get(k, 0)) for k in ("l", "r")) / 100000
                h *= 1 - sum(int(crop[0].get(k, 0)) for k in ("t", "b")) / 100000
            ppi = round(914400 * min(w/cx, h/cy))
            distorted = abs((w/h)/(cx/cy)-1) > .05
            metrics.append({"drawing": i, "media": name, "effective_ppi": ppi,
                            "width_cm": round(cx/360000, 2), "aspect_warning": distorted})
            if ppi < 150:
                warnings.append(f"正文插图 {i} 约 {ppi} ppi，建议缩小版面占宽或找更清晰的原图")
            if distorted:
                warnings.append(f"正文插图 {i} 宽高比偏差超过 5%，检查拉伸或旋转")
        except (OSError, KeyError, ValueError, TypeError, ZeroDivisionError):
            warnings.append(f"正文插图 {i} 无法估算清晰度，检查原件或矢量渲染")
    return metrics


def audit_docx(path: Path, max_mb: float) -> dict:
    size_mb = round(path.stat().st_size / (1024 * 1024), 2)
    findings: list[str] = []
    warnings: list[str] = []
    metrics: dict = {"file_size_mb": size_mb, "max_mb": max_mb}

    if path.stat().st_size > max_mb * 1024 ** 2:
        findings.append(f"文件体积 {size_mb} MB 超过常见上传上限 {max_mb} MB")
    elif size_mb > max_mb * 0.85:
        warnings.append(f"文件体积 {size_mb} MB 已接近 {max_mb} MB 上限，导出 PDF 后可能超限")

    with ZipFile(path) as zf:
        bad = zf.testzip()
        if bad:
            findings.append(f"DOCX 压缩包存在损坏条目：{bad}")
        names = zf.namelist()
        root = load_part(zf, "word/document.xml")

        metrics["pictures"] = picture_quality(zf, root, warnings)
        # Media bloat (both single giant files and cumulative PNG bloat)
        media = sorted(
            ((n, zf.getinfo(n).file_size) for n in names if n.startswith("word/media/") and not n.endswith("/")),
            key=lambda x: -x[1],
        )
        total_media_mb = round(sum(sz for _, sz in media) / (1024 * 1024), 2)
        png_heavy = [n for n, sz in media if n.lower().endswith(".png") and sz > 0.8 * 1024 * 1024]
        metrics["media_count"] = len(media)
        metrics["total_media_mb"] = total_media_mb
        metrics["png_over_0_8mb"] = len(png_heavy)
        metrics["top_media_mb"] = [{"name": n, "mb": round(sz / (1024 * 1024), 2)} for n, sz in media[:5]]
        big_media = [n for n, sz in media if sz > 2 * 1024 * 1024]
        if big_media:
            warnings.append(f"存在 {len(big_media)} 个大于 2 MB 的嵌入媒体，建议压缩至 150—300 DPI 以控制导出体积")
        if len(png_heavy) >= 5 or total_media_mb > max_mb * 0.75:
            warnings.append(
                f"累计媒体体积偏大（共 {len(media)} 个文件 / {total_media_mb} MB，其中 {len(png_heavy)} 张 PNG > 0.8 MB），"
                "易触发上传限额；建议压缩分辨率、照片改用 JPEG，并避免双件套文档无必要重复嵌入超大原图"
            )

        # Margins
        narrow_margins = []
        margins_summary = []
        for idx, sp in enumerate(root.xpath(".//w:sectPr", namespaces=NS), 1):
            mar = sp.find(W + "pgMar")
            if mar is None:
                continue
            vals = {k: round(int(mar.get(W + k, "0")) / 566.929, 2) for k in ("top", "bottom", "left", "right")}
            margins_summary.append({"section": idx, **vals})
            for k, v in vals.items():
                if 0 < v < 1.2:
                    narrow_margins.append(f"第{idx}节 {k}={v}cm")
        metrics["margins_cm"] = margins_summary
        if narrow_margins:
            findings.append("存在过窄页边距（打印装订存在裁切风险 <1.2cm）：" + "、".join(narrow_margins))

        # Font soup & sizes
        fonts = Counter(root.xpath(".//w:rFonts/@w:eastAsia", namespaces=NS))
        sizes = Counter(root.xpath(".//w:sz/@w:val", namespaces=NS))
        metrics["eastAsia_fonts"] = dict(fonts.most_common(8))
        metrics["font_size_halfpt_top"] = dict(sizes.most_common(8))
        major_fonts = [f for f, c in fonts.items() if c >= 10]
        if len(major_fonts) >= 3:
            warnings.append(f"正文中文字体混排偏多（共 {len(major_fonts)} 种主要字体：{', '.join(major_fonts[:6])}），建议收敛为 1—2 种")

        # Table protection (require tblHeader on >=3-row, >=3-col data tables; skip KV meta, callouts, field boxes, signature grids)
        tbls = root.xpath(".//w:tbl", namespaces=NS)
        data_tbls = []
        for t in tbls:
            trs = t.xpath("./w:tr", namespaces=NS)
            ncols = len(trs[0].xpath("./w:tc", namespaces=NS)) if trs else 0
            if len(trs) >= 3 and ncols >= 3:
                data_tbls.append(t)
        tbl_hdr = sum(1 for t in data_tbls if t.xpath("./w:tr[1]/w:trPr/w:tblHeader", namespaces=NS))
        tbl_cs = sum(1 for t in data_tbls if t.xpath(".//w:cantSplit", namespaces=NS))
        # Visual monotony / AI-template check: detect too many data tables sharing one solid dark header fill
        hdr_fills = Counter()
        for t in data_tbls:
            shd = t.xpath("./w:tr[1]/w:tc[1]/w:tcPr/w:shd/@w:fill", namespaces=NS)
            if shd and shd[0].upper() not in ("FFFFFF", "AUTO", "F5F7F9", "F6F7F9", "F4F6F9", "F7F5F5", "F7F8FA", "EEF4F2"):
                hdr_fills[shd[0].upper()] += 1
        metrics["solid_header_fills"] = dict(hdr_fills)
        if hdr_fills:
            top_col, top_cnt = hdr_fills.most_common(1)[0]
            if len(data_tbls) >= 4 and top_cnt >= max(4, int(len(data_tbls) * 0.5)):
                warnings.append(
                    f"表格视觉单调风险：{top_cnt}/{len(data_tbls)} 张数据表使用同一实心表头底色 #{top_col}，"
                    "建议改用 three_line / editorial_minimal / financial_ledger 混搭或将占比/竞品/风险转为图表。"
                )
        metrics["tables"] = {
            "total": len(tbls),
            "data_tables": len(data_tbls),
            "with_tblHeader": tbl_hdr,
            "with_cantSplit": tbl_cs,
        }
        if len(data_tbls) >= 2 and tbl_hdr < len(data_tbls) * 0.7:
            warnings.append(f"数据表跨页表头重复保护不足：{tbl_hdr}/{len(data_tbls)} 张多行表设置了 tblHeader")
        if len(data_tbls) >= 2 and tbl_cs < len(data_tbls) * 0.7:
            warnings.append(f"数据表防跨页断行保护不足：{tbl_cs}/{len(data_tbls)} 张多行表设置了 cantSplit")

        # Headings, Word outline styles, keepNext, TOC stale lines (preserve <w:tab/>!), duplicate prose
        headings = []
        toc_stale = 0
        heading_style_cnt = 0
        all_lines = []
        keep_next_cnt = len(root.xpath(".//w:keepNext", namespaces=NS))
        for p in root.xpath(".//w:p", namespaces=NS):
            # Preserve <w:tab/> / <w:ptab/> so manual Word TOC lines with tab leaders are detected accurately
            parts = []
            for node in p.iter():
                if node.tag == W + "t" and node.text:
                    parts.append(node.text)
                elif node.tag in (W + "tab", W + "ptab"):
                    parts.append("\t")
            raw_txt = "".join(parts).strip()
            txt = raw_txt.replace("\t", " ").strip().lstrip("▍ ").strip()
            if not txt:
                continue
            ps = p.find(W + "pPr/" + W + "pStyle")
            if ps is not None:
                sv = (ps.get(W + "val") or "").lower()
                if sv.startswith("heading") or sv in ("1", "2", "3", "4", "title"):
                    heading_style_cnt += 1
            all_lines.append(txt)
            in_tbl = any(a.tag == W + "tc" for a in p.iterancestors())
            if TOC_STALE_RE.search(raw_txt):
                toc_stale += 1
                continue
            if not in_tbl and len(txt) <= 45 and (TOP_CN_HEAD_RE.match(txt) or SEC_NUM_RE.match(txt)):
                # Ignore numeric-only or data lines like '2.5 万元'
                if not re.match(r"^\d+\.\d+\s*(?:万|亿|元|%|％|kW|MW|kg|g|m|cm|L|个|台|人|倍|年|月)", txt):
                    headings.append(txt)
        metrics["keepNext_count"] = keep_next_cnt
        metrics["detected_headings"] = len(headings)
        metrics["word_heading_style_count"] = heading_style_cnt
        metrics["stale_toc_lines"] = toc_stale
        if len(headings) >= 10 and heading_style_cnt == 0:
            warnings.append(
                f"检测到 {len(headings)} 个编号标题但未使用 Word Heading 样式（全部为正文/Normal），"
                "导出 PDF 将缺失书签导航且无法自动更新目录"
            )
        if len(headings) >= 5 and keep_next_cnt < len(headings) * 0.5:
            warnings.append(f"疑似孤立标题风险：检测到 {len(headings)} 个标题但仅 {keep_next_cnt} 处设置 keepNext")
        if toc_stale >= 3:
            warnings.append(f"检测到 {toc_stale} 行疑似手工硬编码页码目录（建议改用 Word 自动目录并在交付前更新域）")

        # Duplicate long prose paragraphs (>= 35 chars & >= 12 CJK chars to avoid code-line false positives)
        long_prose = [ln for ln in all_lines if len(ln) >= 35 and len(re.findall(r"[\u4e00-\u9fff]", ln)) >= 12]
        dup_prose = [(ln[:28], c) for ln, c in Counter(long_prose).items() if c >= 2]
        metrics["duplicate_long_prose_count"] = sum(c - 1 for _, c in dup_prose)
        if dup_prose:
            warnings.append("检测到疑似重复粘贴的长段落：" + "；".join(f"「{s}…」(×{c})" for s, c in dup_prose[:4]))

        hd_check = check_heading_issues(headings)
        warnings.extend(hd_check["issues"])
        metrics["heading_audit"] = hd_check

        # Core metadata
        nonempty_meta = []
        if "docProps/core.xml" in names:
            cr = load_part(zf, "docProps/core.xml")
            for el in cr.iter():
                tag = el.tag.split("}")[-1]
                if tag in ("creator", "lastModifiedBy", "title") and (el.text or "").strip():
                    nonempty_meta.append(f"{tag}={el.text.strip()}")
        metrics["core_metadata_nonempty"] = len(nonempty_meta)
        if nonempty_meta:
            warnings.append("文档属性非空（盲审提交前须清理作者/修改者/标题）：" + "、".join(m.split("=")[0] for m in nonempty_meta))

        full_text = "\n".join(all_lines)
        metrics["non_whitespace_chars"] = len(re.sub(r"\s+", "", full_text))
        buzz = {w: full_text.count(w) for w in BUZZWORDS if full_text.count(w) > 0}
        sup = {w: full_text.count(w) for w in SUPERLATIVES if full_text.count(w) > 0}
        metrics["buzzwords"] = buzz
        metrics["superlatives"] = sup
        if sum(buzz.values()) >= 8:
            warnings.append("高频 AI 腔/模板词较多：" + "、".join(f"{k}({v})" for k, v in sorted(buzz.items(), key=lambda x: -x[1])[:6]))
        if sup:
            warnings.append("存在绝对化/自评词汇（须核验查新依据）：" + "、".join(f"{k}({v})" for k, v in sup.items()))
        for label, pat in TYPOS:
            c = len(pat.findall(full_text))
            if c:
                warnings.append(f"疑似排版错漏（{label}）：{c} 处")

    return {
        "file_type": "docx",
        "metrics": metrics,
        "errors": findings,
        "warnings": warnings,
        "passed": not findings,
    }


def audit_pdf(path: Path, max_mb: float) -> dict:
    size_mb = round(path.stat().st_size / (1024 * 1024), 2)
    findings: list[str] = []
    warnings: list[str] = []
    info = read_pdf_info(path)
    pages = info["pages_text"]
    metrics: dict = {
        "file_size_mb": size_mb,
        "max_mb": max_mb,
        "pages": info["page_count"],
        "pdf_backend": info["backend"],
    }
    if path.stat().st_size > max_mb * 1024 ** 2:
        findings.append(f"PDF 体积 {size_mb} MB 超过常见上传上限 {max_mb} MB")
    elif size_mb > max_mb * 0.85:
        warnings.append(f"PDF 体积 {size_mb} MB 已接近 {max_mb} MB 上限")

    little_text = [i + 1 for i, t in enumerate(pages) if len(t.strip()) < 20]
    metrics["low_text_pages"] = little_text[:20]
    if little_text:
        warnings.append(f"有 {len(little_text)} 页文字极少（可能是纯图页或扫描件，需确认是否需 OCR）")

    full_text = "\n".join(pages)
    metrics["non_whitespace_chars"] = len(re.sub(r"\s+", "", full_text))
    headings = []
    toc_stale = 0
    for ln in full_text.splitlines():
        s = ln.strip()
        if not s:
            continue
        if TOC_STALE_RE.search(s):
            toc_stale += 1
            continue
        if len(s) <= 42 and (TOP_CN_HEAD_RE.match(s) or SEC_NUM_RE.match(s)):
            if not re.match(r"^\d+\.\d+\s*(?:万|亿|元|%|％|kW|MW|kg|g|m|cm|L|个|台|人|倍|年|月)", s):
                headings.append(s)
    metrics["detected_headings"] = len(headings)
    metrics["stale_toc_lines"] = toc_stale
    hd_check = check_heading_issues(headings)
    warnings.extend(hd_check["issues"])
    metrics["heading_audit"] = hd_check

    buzz = {w: full_text.count(w) for w in BUZZWORDS if full_text.count(w) > 0}
    sup = {w: full_text.count(w) for w in SUPERLATIVES if full_text.count(w) > 0}
    metrics["buzzwords"] = buzz
    metrics["superlatives"] = sup
    if sum(buzz.values()) >= 8:
        warnings.append("高频 AI 腔/模板词较多：" + "、".join(f"{k}({v})" for k, v in sorted(buzz.items(), key=lambda x: -x[1])[:6]))
    if sup:
        warnings.append("存在绝对化/自评词汇（须核验查新依据）：" + "、".join(f"{k}({v})" for k, v in sup.items()))
    for label, pat in TYPOS:
        c = len(pat.findall(full_text))
        if c:
            warnings.append(f"疑似排版错漏（{label}）：{c} 处")

    meta_nonempty = [k for k, v in (info["metadata"] or {}).items() if str(v).strip() and k.lower() in ("author", "creator", "title")]
    metrics["pdf_metadata_nonempty"] = meta_nonempty
    if meta_nonempty:
        warnings.append("PDF 元数据非空（盲审前须清理）：" + "、".join(meta_nonempty))

    return {
        "file_type": "pdf",
        "metrics": metrics,
        "errors": findings,
        "warnings": warnings,
        "passed": not findings,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="深度审计 DOCX/PDF 排版规范、字体混排、表格保护、标题跳号、体积超限与套话")
    parser.add_argument("document", type=Path)
    parser.add_argument("--max-mb", type=float, default=20.0, help="上传文件体积上限（MB，默认 20.0）")
    parser.add_argument("--out", type=Path, help="输出 JSON 报告路径")
    parser.add_argument("--anonymize-label", default="", help="报告中使用的脱敏标签，避免写入真实文件名")
    args = parser.parse_args()

    ext = args.document.suffix.lower()
    if ext == ".docx":
        try:
            report = audit_docx(args.document, args.max_mb)
        except (BadZipFile, KeyError, OSError) as exc:
            raise SystemExit(f"DOCX 读取失败：{exc}") from exc
    elif ext == ".pdf":
        report = audit_pdf(args.document, args.max_mb)
    else:
        raise SystemExit("仅支持 .docx 或 .pdf")

    report["label"] = args.anonymize_label or args.document.name
    rendered = json.dumps(report, ensure_ascii=False, indent=2)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
