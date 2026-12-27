"""Keep presentation, transcript and page-excerpt studies separate from full manuscripts."""
from __future__ import annotations

from hashlib import sha256
from pathlib import Path
import re

from case_deck import profile_deck, ROLES
from material_download import _pdf, store_file
from winner_profile import profile

SUPPORT = {"deck", "speech", "excerpt"}
LABELS = {"deck": "答辩演示", "speech": "答辩讲稿", "excerpt": "文档节选"}


def reviewed_span(raw):
    """Validate selection policy before any network request or cache lookup."""
    kind = raw.get("kind")
    span = raw.get("span")
    if kind not in {"excerpt", "speech"}:
        if span is not None:
            raise ValueError("Only excerpts and speeches support a range")
        return None
    if (raw.get("verified") is not True or not re.fullmatch(r"[0-9a-f]{64}", str(raw.get("sha256", "")))
            or not isinstance(span, list)
            or len(span) != 2 or any(type(n) is not int for n in span) or not 1 <= span[0] <= span[1]):
        raise ValueError("Excerpts and speeches require a reviewed source digest and inclusive span")
    return span


def save_selected(data, folder, raw):
    """Select public pages or lines from a reviewed, hash-bound source. Keep no form pages."""
    span = reviewed_span(raw)
    if span is None:
        return store_file(data, folder, "winner")
    if raw["sha256"] != sha256(data).hexdigest():
        raise ValueError("Selection source digest changed")
    start, end = span
    if raw["kind"] == "excerpt":
        import pymupdf
        if not data.startswith(b"%PDF-") or _pdf(data)["pages"] < end:
            raise ValueError("Page range outside PDF")
        with pymupdf.open(stream=data, filetype="pdf") as original, pymupdf.open() as public:
            public.insert_pdf(original, from_page=start-1, to_page=end-1, links=False, annots=False, widgets=False)
            reduced = public.tobytes(garbage=4, deflate=True, no_new_id=True)
        if len(reduced) > 25_000_000:
            raise ValueError("Selected pages exceed local limits")
        return store_file(reduced, folder, "winner")
    if len(data) > 1_000_000 or b"\x00" in data:
        raise ValueError("Expected a small UTF-8 transcript")
    lines = data.decode("utf-8-sig").splitlines()
    if end > len(lines):
        raise ValueError("Line range outside transcript")
    plain = ("\n".join(lines[start-1:end]) + "\n").encode()
    key = sha256(plain).hexdigest()
    path = folder.resolve() / (key + ".txt")
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_symlink():
        raise ValueError("Unexpected transcript symlink")
    try:
        with path.open("xb") as f:
            f.write(plain)
    except FileExistsError:
        if path.read_bytes() != plain:
            raise ValueError("Transcript content changed")
    return {"path": str(path), "format": "txt", "bytes": len(plain), "sha256": key}


def study(path: Path, kind, span=None):
    if kind == "deck":
        return profile_deck(path)
    if not span:
        raise ValueError("Missing reviewed page or line range")
    if kind == "excerpt":
        info = profile(path)
        info["source_pages"] = span
        return info
    start = span[0]
    text = path.read_text(encoding="utf-8")
    outline = []
    for i, line in enumerate(text.splitlines(), start):
        if len(line) < 12 or line.startswith(("#", "![")):
            continue
        roles = [role for role, pattern in ROLES if re.search(pattern, line.casefold())]
        outline.append({"line": i, "characters": len(line), "roles": roles[:3],
                        "quantified": bool(re.search(r"\d+[%％倍项个秒]", line))})
    usable = len(outline) >= 2 and len(text) >= 100
    return {"format": "txt", "usable": usable, "reasons": [] if usable else ["too_short"],
            "text_sha256": sha256(text.encode()).hexdigest(), "outline": outline}


def guide_path(row):
    return "study/" + row["sha256"] + ".html"


def write_study(root, row, info):
    """Write a local reading guide, never raw slide text or participant names."""
    path = root / "study"
    if path.is_symlink():
        raise ValueError("Study directory must be local")
    path.mkdir(exist_ok=True)
    html = root / guide_path(row)
    if html.is_symlink():
        raise ValueError("Study page must stay local")
    from html import escape
    detail, kind = [], row["kind"]
    if kind == "deck":
        slides = info["outline"]
        detail.append(f'共 {info["slides"]} 页。按文字和对象识别，图表内容及无文字页面请回原页复核。')
        for s in slides:
            where = f'第 {s["slide"]} 页'
            if s["hidden"]:
                detail.append(where + " · 隐藏页，已排除")
                continue
            marks = "、".join(s["evidence"]) or "待核对"
            chart = f' · 原生图表 {s["charts"]} · 表格 {s["tables"]}' if s["charts_known"] else ""
            detail.append(f'{where} · {s["role"]} · 图片 {s["images"]}{chart} · 证据线索 {marks}')
    elif kind == "speech":
        for line in info["outline"]:
            role = "、".join(line["roles"]) or "论述"
            detail.append(f'原文第 {line["line"]} 行 · {role} · {line["characters"]} 字符' +
                          (" · 含数量表述" if line["quantified"] else ""))
    else:
        begin, end = info["source_pages"]
        detail.append(f"选读原文件第 {begin}–{end} 页。目录和图表按本地节选重新编号。")
        from entry_strategy import PURPOSE
        for s in info["sections"]:
            label = PURPOSE.get(s["function"], (s["function"],))[0]
            detail.append(f'{s["locator"]} · {label}')
        detail.append("图表线索 · " + "、".join(info["visuals"].get("types", [])))
    doc = """<!doctype html><html lang="zh"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
<title>竞赛助手 · 阅读笔记</title>
<style>body{max-width:860px;margin:40px auto;padding:0 5%;font:17px/1.75 system-ui;color:#123740}
h1{font-size:clamp(24px,4vw,36px)}p{color:#235b56}li{border-top:1px solid #dae4de;padding:9px 0}
small{color:#546974}strong{color:#b14919}</style>"""
    doc += "<strong>" + LABELS[kind] + "</strong><h1>" + escape(row["title"]) + "</h1>"
    doc += "<p>" + escape(" · ".join(str(row.get(k, "")) for k in ("event","year","school","award"))) + "</p>"
    doc += "<p>" + escape(row["summary"]) + "</p><small>" + escape(row["locator"]) + "</small>"
    doc += "<h2>阅读顺序与核对位置</h2><ul>" + "".join("<li>"+escape(line)+"</li>" for line in detail) + "</ul></html>"
    html.write_text(doc, encoding="utf-8")
    return html.relative_to(root).as_posix()
