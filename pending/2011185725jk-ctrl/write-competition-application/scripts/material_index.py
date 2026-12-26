"""A static, self-contained index for a local material folder."""
from html import escape
from pathlib import Path
import re
from urllib.parse import quote, unquote, urlsplit


CSS = """
*{box-sizing:border-box}
body{margin:0;background:#f5f6f4;color:#193442;font:15px/1.55 system-ui,"Microsoft YaHei",sans-serif}
main{width:min(1140px,92%);margin:36px auto 72px}
header{border-top:5px solid #167366;padding:20px 0}
h1,h2,h3,p{margin:0;overflow-wrap:anywhere}
h1{font-size:clamp(26px,4vw,40px);font-weight:670;letter-spacing:-.025em}
h2{font-size:21px;margin:36px 0 14px;scroll-margin-top:12px}
h3{font-size:16px;line-height:1.45}
a{color:#086459;text-underline-offset:3px;overflow-wrap:anywhere}
a:hover{color:#91430b}a:focus-visible{outline:3px solid #d88834;outline-offset:4px}
h3 a{color:inherit;text-decoration:none}
nav,.files,footer{display:flex;flex-wrap:wrap;gap:10px 20px}
nav{border-block:1px solid #ccd5d8;padding:12px 0}
nav a{text-decoration:none;font-weight:620}
.files{margin-top:16px;gap:8px}
.files a{background:#193442;color:white;padding:7px 13px;border-radius:6px;text-decoration:none}
.files a:hover{background:#086459}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(290px,100%),1fr));gap:18px}
article{background:white;border:1px solid #dbe2e1;border-radius:12px;overflow:hidden;display:flex;flex-direction:column}
.preview,img{display:block;width:100%;height:208px;object-fit:contain;background:#e9eeef}
.info{padding:16px 18px;flex:1}
.status{font-size:13px;color:#075f52;font-weight:650;margin-bottom:7px}
.review{color:#8a4a12}.meta,small{color:#536975;font-size:13px}
p{margin-top:7px}footer{border-top:1px solid #e4e9ea;padding:12px 18px;font-size:14px}
.docs{display:grid;gap:10px}
.docs article{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center}
.docs footer{border:0}
ul{background:#fff8ee;border-left:3px solid #bb7431;padding:14px 18px 14px 36px;overflow-wrap:anywhere}
li+li{margin-top:8px}
@media(max-width:660px){main{margin-top:16px}.docs article{display:block}.docs footer{padding-top:0}}
@media print{body{background:white}article,li{break-inside:avoid}nav{display:none}}
"""


def text(value):
    return escape(str(value)) if value is not None else ""


def relative(root, name):
    if (not isinstance(name, str) or re.search(r"[\x00-\x1f\\:]", name)
            or any(not p or p in (".", "..") for p in name.split("/"))
            or unquote(name) != name):
        return ""
    try:
        if (root / name).resolve().is_relative_to(root):
            return quote(name, safe="/")
    except (OSError, RuntimeError):
        pass
    return ""


def external(url):
    if not isinstance(url, str) or re.search(r"[\x00-\x20\\]", url):
        return ""
    try:
        parsed = urlsplit(url)
        if (parsed.scheme == "https" and parsed.hostname and parsed.username is None
                and parsed.port in (None, 443)):
            return text(url)
    except ValueError:
        pass
    return ""


def write_index(out: Path, report: dict) -> None:
    root = Path(out).resolve()
    root.mkdir(parents=True, exist_ok=True)
    zh = report.get("language", "zh") != "en"

    def tr(cn, en):
        return cn if zh else en

    title = tr("参赛素材与参考文件", "Competition materials")
    placed = {r["id"]: r.get("section") for r in report.get("placements", []) if r.get("id")}
    files = report.get("files", [])
    parts = [f'<!doctype html><html lang="{tr("zh-CN","en")}"><head><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width,initial-scale=1">',
             """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">""",
             f'<title>{title}</title><style>{CSS}</style></head><body><main><header><h1>{title}</h1>']
    downloads = [f'<a href="{url}">{text(Path(name).name)}</a>' for name in report.get("outputs", [])
                 if (url := relative(root, name))]
    if downloads:
        parts.append(f'<div class="files">{"".join(downloads)}</div>')
    parts.append('</header>')

    def card(row):
        photo = row.get("role") == "image"
        path = relative(root, row.get("path"))
        label = text(row.get("title") or (Path(row["path"]).name if path else row.get("id")) or "—")

        def link(content):
            return f'<a href="{path}">{content}</a>' if path else content

        preview = ""
        status = ""
        if photo:
            thumb = relative(root, row.get("preview")) or path
            if thumb and Path(thumb).suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"}:
                preview = link(f'<img src="{thumb}" loading="lazy" alt="{label}">')
            uid = row.get("id")
            if uid in placed:
                tag = tr("已配图", "Placed") + (f" · {text(placed[uid])}" if placed[uid] else "")
            elif row.get("eligible") is True:
                tag = tr("候选配图", "Candidate")
            else:
                tag = tr("仅供核对", "Review only")
            status = f'<p class="status{" review" if not row.get("eligible") else ""}">{tag}</p>'
        meta = [text(row.get("year")), text(row.get("format")).upper()]
        if row.get("pages"):
            meta.append(text(row["pages"]) + tr(" 页", " pp."))
        if photo and row.get("width") and row.get("height"):
            meta.append(f'{text(row["width"])} × {text(row["height"])} px')
        n = row.get("bytes")
        if isinstance(n, int) and n >= 0:
            meta.append(f"{n/1048576:.2f} MiB" if n >= 1048576 else f"{n/1024:.1f} KiB")
        details = " · ".join(filter(None, meta))
        notes = "".join(f'<p>{text(row[k])}</p>' for k in ("context", "source") if row.get(k))
        if row.get("license"):
            notes += f'<p class="meta">{tr("许可", "License")} · {text(row["license"])}</p>'
        links = [link(tr("打开文件", "Open file"))] if path else []
        if page := external(row.get("page")):
            links.append(f'<a href="{page}" rel="noopener noreferrer">{tr("来源页", "Source page")}</a>')
        footer = f'<footer>{"".join(links)}</footer>' if links else ""
        return (f'<article>{preview}<div class="info">{status}<h3>{link(label)}</h3>'
                f'<p class="meta">{details}</p>{notes}</div>{footer}</article>')

    nav, sections = [], []
    for role, heading in [("image", tr("图片", "Images")), ("winner", tr("作品参考", "Reference entries")),
                          ("template", tr("模板", "Templates")), ("issues", tr("待核对", "Needs review"))]:
        issues = role == "issues"
        rows = report.get("issues", []) if issues else [r for r in files if r.get("role") == role]
        if not rows:
            continue
        nav.append(f'<a href="#{role}">{heading} · {len(rows)}</a>')
        sections.append(f'<h2 id="{role}">{heading}</h2>')
        if issues:
            lines = [f'<li><strong>{text(r.get("stage"))}</strong> {text(r.get("reason"))}</li>' for r in rows]
            sections.append(f'<ul>{"".join(lines)}</ul>')
        else:
            cards = "".join(card(r) for r in rows)
            sections.append(f'<div class="{"grid" if role == "image" else "docs"}">{cards}</div>')
    if not files:
        parts.append(f'<p>{tr("暂无已保存的素材。", "No material files saved.")}</p>')
    if nav:
        parts.append(f'<nav>{"".join(nav)}</nav>')
    parts.extend(sections)
    parts.append("</main></body></html>")
    target = root / "index.html"
    if target.is_symlink():
        raise ValueError("Refusing to replace a linked index")
    target.write_text("\n".join(parts), encoding="utf-8")
