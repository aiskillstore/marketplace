"""Build and query a private visual index. Never upload the user's files."""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import posixpath
import re
import subprocess
import tempfile
import unicodedata
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZipFile

from lxml import etree
from PIL import Image, ImageDraw, ImageOps

IMAGES = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tif", ".tiff"}
TYPES = IMAGES | {".pdf", ".docx", ".pptx"}
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
MAX_BYTES = 80 * 1024 ** 2
MAX_PIXELS = 60_000_000


def drawing_description(elem):
    """Look on this picture only, not all the images in a paragraph or slide."""
    parts = []
    for parent in elem.iterancestors():
        name = etree.QName(parent).localname
        if name in {"pic", "inline", "anchor", "shape"}:
            for props in [parent, *parent.xpath(
                './/*[local-name()="docPr" or local-name()="cNvPr"]'
            )]:
                for key in ("title", "descr", "alt"):
                    value = props.get(key, "").strip()[:400]
                    if value and value not in parts:
                        parts.append(value)
        if name in {"p", "spTree", "drawing"}:
            break
    return " ".join(parts)


def office_images(path):
    """Only local package relationships. Preserve every occurrence and nearby text."""
    with ZipFile(path) as z:
        xml = etree.XMLParser(resolve_entities=False, no_network=True)
        members = set(z.namelist())
        for part in sorted(members):
            if not re.fullmatch(r"word/(document|header\d+|footer\d+)\.xml|ppt/slides/slide\d+\.xml", part):
                continue
            folder, name = posixpath.split(part)
            rels = f"{folder}/_rels/{name}.rels"
            if rels not in members:
                continue
            if any(z.getinfo(member).file_size > MAX_BYTES for member in (part, rels)):
                raise ValueError(f"Oversized XML part: {part}")
            targets = {
                rel.get("Id"): posixpath.normpath(posixpath.join(folder, unquote(rel.get("Target")))).lstrip("/")
                for rel in etree.fromstring(z.read(rels), xml)
                if rel.get("Id") and rel.get("Target") and rel.get("Type", "").endswith("/image")
                and rel.get("TargetMode") != "External"
            }
            root = etree.fromstring(z.read(part), xml)
            nodes = [root] if folder == "ppt/slides" else root.xpath('.//*[local-name()="p" and namespace-uri()="http://schemas.openxmlformats.org/wordprocessingml/2006/main"]')
            texts = ["".join(n.xpath('.//*[local-name()="t"]/text()')).strip() for n in nodes]
            for i, node in enumerate(nodes):
                for elem in node.iter():
                    rid = elem.get(NS_REL + "embed") or elem.get(NS_REL + "id")
                    if rid not in targets:
                        continue
                    media = targets[rid]
                    location = f"{part}#{i+1} {media}"
                    nearby = " ".join(t[:180] for t in texts[max(0, i-1):i+2])
                    context = f"{drawing_description(elem)} {nearby}".strip()
                    if media not in members or z.getinfo(media).file_size > MAX_BYTES:
                        yield location, context, None
                    else:
                        yield location, context, z.read(media)


def sources(path, pdf_mode):
    if path.suffix.lower() in IMAGES:
        yield "original", "", path.read_bytes() if path.stat().st_size <= MAX_BYTES else None
    elif path.suffix.lower() == ".pdf":
        import pymupdf
        with pymupdf.open(path) as doc:
            if doc.needs_pass:
                raise ValueError("Encrypted PDF: supply an accessible copy")
            for page in doc:
                context = page.get_text()[:1200]
                if pdf_mode in ("both", "pages"):
                    scale = min(2, 2400 / max(page.rect.width, page.rect.height))
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                    yield f"page={page.number+1}", context, pix.tobytes("png")
                if pdf_mode in ("both", "images"):
                    seen = set()
                    for xref, _, w, h, *_ in page.get_images():
                        if xref in seen:
                            continue
                        seen.add(xref)
                        data = doc.extract_image(xref) if w*h <= MAX_PIXELS else None
                        yield f"page={page.number+1} xref={xref}", context, data.get("image") if data else None
    else:
        yield from office_images(path)


def save_preview(data, dest):
    if not data or len(data) > MAX_BYTES:
        raise ValueError("unavailable or over 80 MiB / 60 MP")
    with Image.open(io.BytesIO(data)) as original:
        if original.width * original.height > MAX_PIXELS:
            raise ValueError("over 60 MP")
        im = ImageOps.exif_transpose(original)
        size = im.size
        im.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
        rgba = im.convert("RGBA")
        preview = Image.new("RGB", im.size, "white")
        preview.paste(rgba, mask=rgba.getchannel("A"))
        preview.save(dest)
        return size


def recognize(paths, engine, language):
    if engine == "windows":
        with tempfile.TemporaryDirectory() as folder:
            manifest = Path(folder) / "paths.json"
            manifest.write_text(json.dumps([str(p) for p in paths]), encoding="utf-8")
            cmd = ["powershell.exe", "-NoProfile", "-NonInteractive", "-File",
                   str(Path(__file__).with_name("windows_ocr.ps1")), "-Manifest", str(manifest)]
            if language:
                cmd.extend(["-Language", language])
            run = subprocess.run(cmd, capture_output=True, timeout=60 + 20 * len(paths))
            if run.returncode:
                raise RuntimeError(run.stderr.decode("utf-8", "replace")[:400])
            return [json.loads(s) for s in run.stdout.decode("utf-8-sig").splitlines() if s.strip()]
    results = []
    for path in paths:
        run = subprocess.run(["tesseract", str(path), "stdout", "-l", language or "chi_sim+eng"],
                             capture_output=True, encoding="utf-8", errors="replace", timeout=90)
        results.append({"error": run.stderr[:400]} if run.returncode else {"text": run.stdout})
    return results


def sheets(out, items, prefix):
    paths = []
    for start in range(0, len(items), 12):
        batch = items[start:start+12]
        canvas = Image.new("RGB", (1080, 280 * ((len(batch)+2)//3)), "#eef1f5")
        draw = ImageDraw.Draw(canvas)
        for j, item in enumerate(batch):
            x, y = j % 3 * 360, j // 3 * 280
            draw.rectangle((x+4, y+4, x+355, y+275), fill="white")
            source = (out / item["preview"]).resolve()
            if not source.is_relative_to(out.resolve() / "preview"):
                raise ValueError("预览路径超出本地索引目录")
            with Image.open(source) as im:
                if max(im.size) > 2400:
                    raise ValueError("预览图尺寸异常，请重建索引")
                im.thumbnail((338, 226), Image.Resampling.LANCZOS)
                canvas.paste(im, (x+(360-im.width)//2, y+(240-im.height)//2))
            draw.text((x+14, y+246), f"{item['id']}    {item['width']} x {item['height']}",
                      fill="#173954", font_size=16)
        target = out / f"{prefix}-{start//12+1:03}.jpg"
        canvas.save(target, quality=90)
        paths.append(target.name)
    return paths


def build(args):
    out = args.out.resolve()
    (out / "preview").mkdir(parents=True, exist_ok=True)
    unique, errors, inputs = {}, [], set()
    for root in args.inputs:
        if not root.exists():
            errors.append({"source": str(root), "error": "missing"})
        for path in root.rglob("*") if root.is_dir() else [root]:
            if path.is_file() and out not in path.resolve().parents and path.suffix.lower() in TYPES:
                inputs.add(path.resolve())
    for path in sorted(inputs):
        try:
            for location, context, data in sources(path, args.pdf_mode):
                src = {"file": str(path), "location": location, "context": context.strip()}
                try:
                    key = hashlib.sha256(data or b"").hexdigest()
                    if key not in unique:
                        name = f"V{key[:12]}"
                        target = f"preview/{name}.png"
                        w, h = save_preview(data, out / target)
                        unique[key] = {"id": name, "sha256": key, "width": w, "height": h,
                                       "preview": target, "sources": [], "ocr": ""}
                        # Keep a distinct identity for every original. Group matching visible
                        # pixels only at search time, and only for unscaled previews.
                        if max(w, h) <= 2400:
                            unique[key]["preview_sha256"] = hashlib.sha256((out / target).read_bytes()).hexdigest()
                    unique[key]["sources"].append(src)
                except Exception as exc:
                    errors.append({**src, "error": str(exc)})
        except Exception as exc:
            errors.append({"source": str(path), "error": str(exc)})
    items = list(unique.values())
    if args.ocr != "none" and items:
        try:
            results = recognize([out / x["preview"] for x in items], args.ocr, args.lang)
            for x, result in zip(items, results, strict=True):
                x["ocr"] = result.get("text", "")
                if result.get("error"):
                    errors.append({"source": x["id"], "error": result["error"]})
        except Exception as exc:
            errors.append({"ocr": args.ocr, "error": str(exc)})
    summary = {"input_count": len(inputs), "unique_count": len(items), "ocr": args.ocr,
               "sheets": sheets(out, items, "sheet"), "errors": errors}
    (out / "visuals.json").write_text(json.dumps({**summary, "items": items}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))
    return 2 if errors or not items else 0


def compact(text):
    """Fold Latin accents, OCR whitespace and width without dropping other scripts' marks."""
    folded = unicodedata.normalize("NFKC", text).casefold()
    latin = False
    result = []
    for char in unicodedata.normalize("NFD", folded):
        if char.isspace() or char in "\u200b\ufeff":
            continue
        if unicodedata.combining(char):
            if latin:
                continue
        else:
            latin = "LATIN" in unicodedata.name(char, "")
        result.append(char)
    return unicodedata.normalize("NFC", "".join(result))


def is_page(source):
    return bool(re.fullmatch(r"page=\d+", source["location"]))


def rank_images(items, tags, query, *, match="any", exclude=(), min_width=0, source_type="any"):
    """Rank keyword coverage first. Match each field separately to avoid joined phrases."""
    keywords = set(map(compact, query)) - {""}
    ignored = set(map(compact, exclude)) - {""}
    if not keywords:
        raise ValueError("请输入非空检索词")
    if not isinstance(tags, dict):
        raise ValueError("标签文件应按图片 ID 存储")
    hits = []
    for item in items:
        if item["width"] < min_width:
            continue
        src = [row for row in item["sources"]
               if source_type == "any" or is_page(row) == (source_type == "page")]
        if not src:
            continue
        labels = tags.get(item["id"], [])
        if isinstance(labels, str):
            labels = [labels]
        if not isinstance(labels, list) or any(not isinstance(s, str) for s in labels):
            raise ValueError(f"{item['id']} 标签应为字符串或字符串数组")
        fields = {
            "tags": (5, labels),
            "ocr": (4, [item.get("ocr", "")]),
            "filename": (3, [Path(r["file"]).stem for r in src]),
            "context": (2, [r["context"] for r in src]),
        }
        reasons, matched, score = {}, set(), 0
        for key, (weight, texts) in fields.items():
            normalized = set(map(compact, texts))
            if any(term in text for text in normalized for term in ignored):
                break
            found = {term for term in keywords if any(term in text for text in normalized)}
            if found:
                reasons[key] = sorted(found)
                score += weight * len(found)
                matched.update(found)
        else:
            if matched and (match != "all" or matched == keywords):
                hits.append({**item, "score": score, "matches": reasons, "matched_terms": sorted(matched),
                             "page_only": all(is_page(row) for row in src)})
    hits.sort(key=lambda row: (-len(row["matched_terms"]), -row["score"], row["page_only"],
                               -row["width"] * row["height"], row["id"]))
    return hits


def group_previews(hits):
    """Preserve all matched source records, including different file encodings."""
    groups = {}
    for hit in hits:
        key = hit.get("preview_sha256") or hit["id"]
        if key in groups:
            groups[key].setdefault("same_preview", []).append(hit)
        else:
            groups[key] = dict(hit)
    return list(groups.values())


def search(args):
    out = args.out.resolve()
    items = json.loads((out / "visuals.json").read_text(encoding="utf-8"))["items"]
    tags = json.loads(args.tags.read_text(encoding="utf-8-sig")) if args.tags else {}
    hits = rank_images(items, tags, args.query, match=getattr(args, "match", "any"),
                       exclude=getattr(args, "exclude", ()), min_width=getattr(args, "min_width", 0),
                       source_type=getattr(args, "source_type", "any"))
    groups = group_previews(hits)
    best = groups[:args.limit]
    summary = {"hit_count": len(hits), "distinct_previews": len(groups), "sheets": sheets(out, best, "match")}
    (out / "matches.json").write_text(json.dumps({**summary, "items": best}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False))
    return 0


def main():
    parser = argparse.ArgumentParser(description="本地图片、Word、演示文件和 PDF 图像目录与检索")
    parser.add_argument("inputs", nargs="*", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--pdf-mode", choices=["pages", "images", "both"], default="both")
    parser.add_argument("--ocr", choices=["none", "windows", "tesseract"], default="none")
    parser.add_argument("--lang", help="Windows 如 zh-Hans-CN，Tesseract 如 chi_sim+eng")
    parser.add_argument("--query", nargs="+")
    parser.add_argument("--match", choices=("any", "all"), default="any", help="匹配任意或全部检索词")
    parser.add_argument("--exclude", nargs="+", default=[], help="排除含任一指定词的候选")
    parser.add_argument("--min-width", type=int, default=0, help="最低像素宽度（PDF 整页取渲染宽度）")
    parser.add_argument("--source-type", choices=("any", "image", "page"), default="any",
                        help="image 仅独立或内嵌图；page 仅 PDF 整页")
    parser.add_argument("--tags", type=Path, help="视觉复核标签 JSON，按图片 ID 存放")
    parser.add_argument("--limit", type=int, default=24)
    args = parser.parse_args()
    if bool(args.inputs) == bool(args.query) or args.limit < 1 or args.min_width < 0:
        parser.error("指定素材路径建库，或仅用 --query 检索已有目录。limit 必须大于 0")
    if args.inputs and (args.exclude or args.min_width or args.source_type != "any" or args.match != "any"):
        parser.error("筛选选项需要配合 --query 使用")
    try:
        return search(args) if args.query else build(args)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        parser.exit(2, f"索引操作失败，请检查输入，勿复用旧结果：{exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
