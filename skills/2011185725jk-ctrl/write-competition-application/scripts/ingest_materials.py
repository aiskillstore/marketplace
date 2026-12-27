#!/usr/bin/env python3
"""Build a local, deduplicated material index without judging award status."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from pathlib import Path
from zipfile import BadZipFile, ZipFile

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from lxml import etree
from pdf_utils import read_pdf_info

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W_NS}
W = f"{{{W_NS}}}"
SUPPORTED = {".docx", ".pdf", ".txt", ".md"}
HEADING_RE = re.compile(
    r"^(?:第[一二三四五六七八九十百零0-9]+[章节篇部分]*|"
    r"[一二三四五六七八九十]+[、.．]|"
    r"\d+(?:\.\d+){0,3}(?:\s|、|．|\.)|"
    r"[（(][一二三四五六七八九十0-9]+[）)])"
)
VERSION_RE = re.compile(r"(?:^|[^A-Za-z])[vV]\s*(\d{1,4})(?:\D|$)")


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def normalized_hash(text: str) -> str:
    normalized = re.sub(r"\s+", "", text).casefold()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def paragraph_text(p: etree._Element) -> str:
    pieces: list[str] = []
    for node in p.iter():
        if node.tag == W + "t" and node.text:
            pieces.append(node.text)
        elif node.tag == W + "tab":
            pieces.append("\t")
        elif node.tag in (W + "br", W + "cr"):
            pieces.append("\n")
    return "".join(pieces).strip()


def heading_candidate(text: str, style: str = "", outline: str | None = None) -> bool:
    text = text.strip()
    if not text or len(text) > 100 or "\n" in text:
        return False
    if "heading" in style.casefold() or "标题" in style or outline is not None:
        return True
    if re.fullmatch(r"(?:摘\s*要|执行摘要|项目摘要|项目简介|目录|附录|参考文献|附\s*件)", text):
        return True
    return bool(HEADING_RE.match(text))


def extract_docx(path: Path) -> dict:
    lines: list[str] = []
    headings: list[dict] = []
    with ZipFile(path) as zf:
        bad = zf.testzip()
        if bad:
            raise ValueError(f"DOCX 损坏条目：{bad}")
        root = etree.fromstring(zf.read("word/document.xml"))
        paragraphs = root.xpath(".//w:p", namespaces=NS)
        for index, p in enumerate(paragraphs, 1):
            text = paragraph_text(p)
            if not text:
                continue
            in_table = any(a.tag == W + "tc" for a in p.iterancestors())
            locator = f"document:p[{index}]"
            lines.append(f"[{locator}]{'[表]' if in_table else ''} {text}")
            styles = p.xpath("./w:pPr/w:pStyle/@w:val", namespaces=NS)
            outlines = p.xpath("./w:pPr/w:outlineLvl/@w:val", namespaces=NS)
            style = styles[0] if styles else ""
            outline = outlines[0] if outlines else None
            if not in_table and heading_candidate(text, style, outline):
                headings.append({"locator": locator, "text": text})
        return {
            "text": "\n".join(lines) + "\n",
            "headings": headings,
            "pages": None,
            "nonempty_paragraphs": len(lines),
            "tables": len(root.xpath(".//w:tbl", namespaces=NS)),
            "media_files": len([n for n in zf.namelist() if n.startswith("word/media/") and not n.endswith("/")]),
            "pages_with_little_text": [],
        }


def extract_pdf(path: Path) -> dict:
    info = read_pdf_info(path)
    chunks: list[str] = []
    headings: list[dict] = []
    little_text: list[int] = []
    for page_number, text in enumerate(info["pages_text"], 1):
        if len(text.strip()) < 20:
            little_text.append(page_number)
        chunks.append(f"===== PDF PAGE {page_number} =====\n{text}")
        for line in text.splitlines():
            line = line.strip()
            if heading_candidate(line):
                headings.append({"page": page_number, "text": line})
    return {
        "text": "\n\n".join(chunks) + "\n",
        "headings": headings[:500],
        "pages": info["page_count"],
        "pdf_backend": info["backend"],
        "nonempty_paragraphs": None,
        "tables": None,
        "media_files": None,
        "pages_with_little_text": little_text,
    }


def suggest_kind(name: str, text: str, pages: int | None) -> str:
    sample = text[:30000]
    if re.search(r"商业计划书|项目计划书", name):
        return "business_or_project_plan"
    if re.search(r"申报书|申报表", name):
        return "application_form"
    if re.search(r"作品概述|系统组成及功能说明|完成情况及性能参数|技术报告|作品说明书", sample):
        return "technical_work_or_description"
    if re.search(r"商业计划书|项目计划书|执行摘要|执行概要", sample):
        return "business_or_project_plan"
    if re.search(r"申报书|申报表", sample):
        return "application_form"
    if pages and pages <= 35 and len(re.sub(r"\s+", "", sample)) / max(pages, 1) < 500:
        return "presentation_or_short_excerpt"
    return "unclassified"


def version_hint(name: str) -> int | None:
    match = VERSION_RE.search(Path(name).stem)
    return int(match.group(1)) if match else None


def collect_inputs(inputs: list[Path], recursive: bool, out: Path) -> tuple[list[Path], list[dict]]:
    files: list[Path] = []
    skipped: list[dict] = []
    seen: set[Path] = set()
    for item in inputs:
        if not item.exists():
            skipped.append({"path": str(item), "reason": "missing"})
            continue
        candidates = item.rglob("*") if recursive and item.is_dir() else item.glob("*") if item.is_dir() else [item]
        for path in candidates:
            if not path.is_file() or out.resolve() in path.resolve().parents:
                continue
            resolved = path.resolve()
            if resolved in seen:
                continue
            seen.add(resolved)
            if path.suffix.lower() in SUPPORTED:
                files.append(path)
            else:
                skipped.append({"path": str(path), "reason": "unsupported_extension"})
    return sorted(files, key=lambda p: str(p).casefold()), skipped


def main() -> int:
    parser = argparse.ArgumentParser(description="建立本地竞赛材料索引，提取文本、标题与版本线索并去除重复")
    parser.add_argument("inputs", nargs="+", type=Path, help="DOCX/PDF/TXT/MD 文件或目录")
    parser.add_argument("--out", type=Path, required=True, help="输出目录，通常位于 02_benchmarks/library 或 03_materials/index")
    parser.add_argument("--recursive", action="store_true", help="递归扫描输入目录")
    args = parser.parse_args()

    out = args.out.resolve()
    text_dir = out / "text"
    record_dir = out / "records"
    text_dir.mkdir(parents=True, exist_ok=True)
    record_dir.mkdir(parents=True, exist_ok=True)
    files, skipped = collect_inputs(args.inputs, args.recursive, out)

    records: list[dict] = []
    file_hashes: dict[str, str] = {}
    text_hashes: dict[str, str] = {}
    for index, path in enumerate(files, 1):
        material_id = f"M{index:03d}"
        file_hash = sha256(path)
        record = {
            "id": material_id,
            "source_file": path.name,
            "source_path": str(path.resolve()),
            "extension": path.suffix.lower(),
            "size": path.stat().st_size,
            "sha256": file_hash,
            "version_hint": version_hint(path.name),
            "role": "project_draft_or_reference_unclassified",
            "award_status": "unverified",
            "duplicate_of": None,
            "text_duplicate_of": None,
        }
        if file_hash in file_hashes:
            record.update({"status": "exact_duplicate", "duplicate_of": file_hashes[file_hash], "text_path": None})
            records.append(record)
            continue
        file_hashes[file_hash] = material_id
        try:
            if path.suffix.lower() == ".docx":
                extracted = extract_docx(path)
            elif path.suffix.lower() == ".pdf":
                extracted = extract_pdf(path)
            else:
                text = path.read_text(encoding="utf-8-sig", errors="replace")
                extracted = {"text": text, "headings": [], "pages": None, "nonempty_paragraphs": len(text.splitlines()),
                             "tables": None, "media_files": None, "pages_with_little_text": []}
            text = extracted.pop("text")
            text_hash = normalized_hash(text)
            record.update(extracted)
            record["text_sha256"] = text_hash
            record["non_whitespace_characters"] = len(re.sub(r"\s+", "", text))
            record["suggested_kind"] = suggest_kind(path.name, text, record["pages"])
            # Matching text can conceal different scans, figures or stamps.
            visual = bool(record.get("media_files") or record.get("pages_with_little_text"))
            if text_hash in text_hashes and not visual and record["extension"] != ".pdf":
                record.update({"status": "text_duplicate", "text_duplicate_of": text_hashes[text_hash], "text_path": None})
            else:
                if not visual and record["extension"] != ".pdf":
                    text_hashes[text_hash] = material_id
                text_path = text_dir / f"{material_id}.txt"
                text_path.write_text(text, encoding="utf-8")
                record["text_path"] = str(text_path.relative_to(out))
                record["status"] = "needs_ocr" if record["pages_with_little_text"] or (visual and not text.strip()) else "indexed"
            (record_dir / f"{material_id}.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        except (BadZipFile, KeyError, OSError, ValueError, RuntimeError, etree.XMLSyntaxError) as exc:
            record.update({"status": "error", "error": f"{type(exc).__name__}: {exc}", "text_path": None})
        records.append(record)

    index = {
        "material_count": len(records),
        "indexed_count": sum(r["status"] == "indexed" for r in records),
        "exact_duplicate_count": sum(r["status"] == "exact_duplicate" for r in records),
        "text_duplicate_count": sum(r["status"] == "text_duplicate" for r in records),
        "error_count": sum(r["status"] == "error" for r in records),
        "note": "文件名、内容和版本号仅为线索；不得据此认定官方模板、获奖等级或作品质量。版本新旧需结合修改时间与用户确认。",
        "skipped": skipped,
        "materials": [{k: v for k, v in record.items() if k != "headings"} for record in records],
    }
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    fields = ["id", "source_file", "status", "suggested_kind", "version_hint", "pages", "non_whitespace_characters",
              "duplicate_of", "text_duplicate_of", "text_path", "award_status"]
    with (out / "index.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(records)
    print(json.dumps({k: index[k] for k in ("material_count", "indexed_count", "exact_duplicate_count", "text_duplicate_count", "error_count")},
                     ensure_ascii=False, indent=2))
    print(f"索引：{out / 'index.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
