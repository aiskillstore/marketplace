"""Offline bilingual case index. Keep only one page of records in the DOM."""
from base64 import b64encode
from hashlib import sha256
from html import escape
import json
from math import isfinite
from pathlib import Path
import re

if __package__:
    from .material_index import external, relative
else:
    from material_index import external, relative


PAGE_SIZE = 20
KINDS = {
    "fulltext": ("作品全文", "Full text"),
    "deck": ("答辩演示", "Presentations"),
    "speech": ("答辩讲稿", "Speeches"),
    "excerpt": ("文档节选", "Excerpts"),
    "showcase": ("作品展示与报道", "Showcases & news"),
    "award_list": ("获奖名单条目", "Award list entries"),
    "related": ("相关材料", "Related material"),
    "unknown": ("类型待核对", "Unknown type"),
}
LEVELS = {
    "cn": ("中国国家级", "National · China"),
    "foreign": ("其他国家全国级", "National · other countries"),
    "national": ("国家级 · 国家待核对", "National · country unknown"),
    "international": ("国际级", "International"),
    "regional": ("区域级", "Regional"),
    "other": ("其他级别", "Other level"),
    "unknown": ("级别待核对", "Unknown level"),
}
STATES = {
    "eligible": ("可参考的获奖全文", "Eligible full texts"),
    "verified": ("奖项已核验", "Award verified"),
    "university": ("高校资料标注", "University attribution"),
    "pending": ("奖项待核验", "Award unverified"),
}


CSS = """
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:#f4f6f5;color:#172f3c;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif}
main,header>div{width:min(1120px,92%);margin:auto}
header{background:#102e39;color:white;border-top:5px solid #4cc6ab}
header>div,.bar,footer,.tags,.links,.search{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header>div,.bar,footer{justify-content:space-between}
header>div{padding:28px 0 36px}
h1,h2,p{margin:0;overflow-wrap:anywhere}
h1{font-size:clamp(26px,4vw,37px);font-weight:670;letter-spacing:-.025em}
header p{font-size:14px;color:#bedbd8}
button,select,input{font:inherit;border-radius:7px;border:1px solid #bccdcf;color:inherit;background:white;padding:9px 12px}
button,select{cursor:pointer}
button:hover,select:hover{border-color:#00806c}
:focus-visible{outline:3px solid #df952d;outline-offset:3px}
#lang{background:transparent;color:#f1fcfa;border-color:#689198;padding:6px 16px}
#lang:hover{background:#224956}
#filters{margin:-13px 0 22px;padding:20px 24px;border:1px solid #d8e0e1;border-radius:12px;background:white;box-shadow:0 6px 20px #16374009}
.search input{flex:1;min-width:0;background:#f7f9f9;font-size:16px}
.search button{color:#075f54}
.controls{display:grid;grid-template-columns:1.6fr .75fr 1.25fr 1.1fr;gap:16px;margin-top:14px}
label,small,.meta,footer{font-size:13px;color:#4d646e}
label{display:block;min-width:0;font-weight:590}
select{display:block;width:100%;margin-top:4px;font-size:14px;color:#182e37;font-weight:450;text-overflow:ellipsis}
.bar{margin-bottom:12px}
.bar strong{font-variant-numeric:tabular-nums}
#kinds,.pager{display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:14px}
#kinds{padding-top:16px;margin-top:16px;border-top:1px solid #e4ebea}
#kinds button,.pager button{padding:6px 11px}
#kinds button{background:#f0f4f4;border-color:transparent}
#kinds button:hover{border-color:#00806c}
#kinds button[aria-pressed=true]{background:#07695d;color:white}
#kinds b{margin-left:7px;font-variant-numeric:tabular-nums}
.pager{justify-content:center;margin:15px auto;font-variant-numeric:tabular-nums}
.pager input{width:5em;padding:6px 4px;text-align:center}
.pager button:disabled{cursor:default;opacity:.5;border-color:#bccdcf}
#results{scroll-margin-top:15px}
article{background:white;border:1px solid #dae2e3;border-radius:10px;margin-bottom:14px;padding:21px 24px;overflow-wrap:anywhere}
article:hover{border-color:#9bbdb9}
.tags{font-size:13px;gap:7px 12px}
.tag{padding:2px 9px;border-radius:5px;font-weight:620;background:#e9eff4;color:#32536a}
.eligible{color:#006254;background:#dff4eb}
.pending{color:#844513;background:#fff0da}
h2{font-size:clamp(18px,2.4vw,22px);line-height:1.4;margin:11px 0 5px}
.event{font-weight:610;color:#305366}
.meta{margin-top:5px}
.reason{color:#076552;font-size:14px;margin-top:9px}
.note{margin-top:10px}
footer{margin-top:16px;padding-top:12px;border-top:1px solid #e5e9eb}
.links{gap:8px 20px}
a{color:#145d79;text-underline-offset:4px;font-size:14px}
a.local{color:#006352;font-weight:650}
a:hover{color:#924610}
.empty{text-align:center;padding:48px 12px;border:1px dashed #adc1c2;border-radius:10px}
main{padding-bottom:50px}
@media(max-width:850px){.controls{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}
@media(max-width:580px){#filters,article{padding:15px}header>div{padding-top:18px}.search button{padding-inline:9px}.search{gap:6px}.bar{gap:4px}
  .pager button,#kinds button{padding:6px}.pager input{width:4em}.pager{gap:4px;font-size:13px}}
@media print{#filters,#lang,.pager{display:none}article{break-inside:avoid}header,header p{background:white;color:#172f3c}}
"""


SCRIPT = r"""
'use strict';
const byId = id => document.getElementById(id);
const {rows, kinds, levels, size} = JSON.parse(byId('catalog').textContent);
const fold = s => s.normalize('NFKC').toLowerCase().normalize('NFD')
  .replace(/([a-z])[\u0300-\u036f]+/g, '$1').normalize('NFC');
const terms = rows.map(r => fold([
  r.id, r.family, r.title, r.event, r.track, r.school, r.year, r.country, r.award,
  r.summary, r.topics, r.matched, r.kind, ...kinds[r.kind], ...levels[r.level]
].join(' ')));
const filters = Array.from(document.querySelectorAll('select'));
const chips = Array.from(document.querySelectorAll('#kinds button'));
const pagers = Array.from(document.querySelectorAll('.pager'));
const tr = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
let matched = [], kind = '', current = 1;

function add(parent, tag, value, style = '') {
  const el = document.createElement(tag);
  el.className = style;
  el.textContent = value;
  parent.append(el);
  return el;
}

function card(r) {
  const el = document.createElement('article');
  const tags = add(el, 'div', '', 'tags');
  add(tags, 'span', tr(...kinds[r.kind]), 'tag');
  add(tags, 'span', tr(...levels[r.level]));
  if (r.status === 'pending') add(tags, 'span', tr('奖项待核验', 'Award unverified'), 'tag pending');
  else if (r.status.includes('university')) add(tags, 'span', tr('高校资料标注', 'University attribution'), 'tag pending');
  else add(tags, 'span', r.level === 'cn' ? tr('中国国奖已核验', 'Chinese national award verified')
                                         : tr('奖项已核验', 'Award verified'), 'tag');
  if (r.kind === 'fulltext') {
    if (r.status.includes('eligible')) add(tags, 'span', tr('可参考全文', 'Eligible full text'), 'tag eligible');
    else add(tags, 'span', tr('全文待复核', 'Full text needs review'));
  }
  add(el, 'h2', r.title || tr('未命名材料', 'Untitled material')).dir = 'auto';
  const event = [r.event, r.track, r.year, r.country].filter(Boolean).join(' · ');
  const entry = [r.school, r.award].filter(Boolean).join(' · ');
  if (event) add(el, 'p', event, 'event');
  if (entry) add(el, 'p', entry);
  if (r.summary) add(el, 'p', tr('短评', 'Note') + ' · ' + r.summary, 'note');
  if (r.topics) add(el, 'p', tr('主题', 'Topics') + ' · ' + r.topics, 'meta');
  const why = [];
  if (r.matched) why.push(tr('匹配词', 'Matched terms') + ' · ' + r.matched);
  if (r.score) why.push(tr('相关分', 'Relevance') + ' ' + r.score);
  if (why.length) add(el, 'p', why.join('　'), 'reason');
  if (r.locator) add(el, 'p', tr('出处', 'Location') + ' · ' + r.locator, 'meta');
  if (r.local || r.page || r.proof_url || r.checked_on) {
    const footer = add(el, 'footer', '');
    const links = add(footer, 'div', '', 'links');
    if (r.local) {
      const label = r.kind === 'fulltext' ? tr('本地全文', 'Local full text')
        : r.kind === 'showcase' ? tr('报道摘录', 'Report excerpt')
        : r.kind === 'award_list' ? tr('名单原页', 'Award list page') : tr('本地原件', 'Local file');
      add(links, 'a', label, 'local').href = r.local;
      if (r.notes) add(links, 'a', tr('查看结构笔记', 'Reading guide'), 'local').href = r.notes;
    }
    for (const [url, label] of [[r.page, tr('材料原页', 'Source page')], [r.proof_url, tr('奖项依据', 'Award source')]]) {
      if (!url) continue;
      const a = add(links, 'a', label);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    if (r.checked_on) add(footer, 'span', tr('核对日期', 'Checked') + ' ' + r.checked_on);
  }
  return el;
}

function render(page, jump = false) {
  const last = Math.max(1, Math.ceil(matched.length / size));
  current = Math.max(1, Math.min(last, Math.trunc(page) || 1));
  const first = (current - 1) * size;
  byId('list').replaceChildren(...matched.slice(first, first + size).map(card));
  byId('count').textContent = matched.length;
  byId('unmatched').hidden = !rows.length || matched.length > 0;
  for (const nav of pagers) {
    nav.hidden = last === 1;
    const input = nav.querySelector('input');
    input.value = current;
    input.max = last;
    nav.querySelector('b').textContent = last;
    for (const button of nav.querySelectorAll('button')) {
      const delta = Number(button.dataset.delta);
      button.disabled = delta < 0 ? current === 1 : current === last;
      button.onclick = () => render(current + delta, true);
    }
  }
  if (jump) byId('results').scrollIntoView();
}

function applyFilters() {
  const words = fold(byId('q').value).split(/\s+/).filter(Boolean);
  const active = filters.filter(f => f.value).map(f => [f.id, f.value]);
  const counts = Object.create(null);
  matched = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!active.every(([key, value]) => key === 'status' ? r.status.includes(value) : r[key] === value)) continue;
    if (!words.every(w => terms[i].includes(w))) continue;
    counts[r.kind] = (counts[r.kind] || 0) + 1;
    counts[''] = (counts[''] || 0) + 1;
    if (!kind || r.kind === kind) matched.push(r);
  }
  for (const chip of chips) {
    chip.setAttribute('aria-pressed', String(chip.value === kind));
    chip.querySelector('b').textContent = counts[chip.value] || 0;
  }
  render(1);
}

for (const chip of chips) chip.onclick = () => { kind = chip.value; applyFilters(); };
for (const nav of pagers) {
  const input = nav.querySelector('input');
  input.onchange = () => render(Number(input.value) || current, true);
  input.onkeydown = event => { if (event.key === 'Enter') input.blur(); };
}
byId('filters').addEventListener('input', event => {
  if (!event.isComposing) applyFilters();
});
byId('q').addEventListener('compositionend', applyFilters);
byId('reset').onclick = () => {
  kind = '';
  byId('q').value = '';
  filters.forEach(f => f.value = '');
  applyFilters();
  byId('q').focus();
};
byId('lang').onclick = () => {
  const lang = tr('en', 'zh');
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-en]').forEach(el => el.textContent = el.dataset[lang]);
  document.title = byId('title').textContent;
  byId('q').placeholder = byId('q').ariaLabel = byId('q').dataset[lang + 'Hint'];
  render(current);
};
byId('filters').hidden = byId('lang').hidden = false;
applyFilters();
"""


def _plain(value):
    return str(value).strip() if isinstance(value, (str, int)) and not isinstance(value, bool) else ""


def _list(value):
    return " · ".join(filter(None, map(_plain, value))) if isinstance(value, list) else ""


def _local(root, name):
    href = relative(root, name)
    if href and Path(name).suffix.lower() in {
        ".pdf", ".txt", ".doc", ".docx", ".odt", ".ppt", ".pptx", ".xlsx", ".zip", ".png", ".jpg", ".jpeg"
    }:
        if (root / name).is_file():
            return href
    return ""


def _digest(content):
    return b64encode(sha256(content.encode()).digest()).decode()


def _record(root, row, paths=None):
    """Keep the public display fields only, and validate links before either rendering path."""
    fields = ("id", "family", "title", "event", "track", "year", "country", "school",
              "award", "summary", "checked_on", "locator")
    data = {k: _plain(row.get(k)) for k in fields}
    data["country"] = country = data["country"].upper()
    kind = _plain(row.get("kind"))
    data["kind"] = kind if kind in KINDS else "unknown"
    level = _plain(row.get("level"))
    if level == "national" and re.fullmatch("[A-Z]{2}", country):
        level = "cn" if country == "CN" else "foreign"
    elif level not in {"national", "international", "regional", "other"}:
        level = "unknown"
    data["level"] = level
    verified = row.get("verified") is True
    data["status"] = "verified" if verified else "pending"
    if verified and row.get("proof_type") == "university":
        data["status"] = "university"
    if verified and kind == "fulltext" and row.get("eligible") is True:
        data["status"] += " eligible"
    for key in ("matched", "topics"):
        data[key] = _list(row.get(key))
    score = row.get("score")
    if type(score) in (float, int) and isfinite(score):
        data["score"] = f"{score:.3g}"
    path = row.get("path")
    if paths is not None and isinstance(path, str):
        if path not in paths:
            paths[path] = _local(root, path)
        data["local"] = paths[path]
    else:
        data["local"] = _local(root, path)
    if (row.get("study_ready") and isinstance(row.get("notes"), str)
            and re.fullmatch(r"study/[0-9a-f]{64}\.html", row["notes"])):
        data["notes"] = relative(root, row["notes"])
    if data["local"] and kind == "award_list" and re.fullmatch(r"p\.\d+", data["locator"]):
        data["local"] += "#page=" + data["locator"][2:]
    for key in ("page", "proof_url"):
        if external(row.get(key)):
            data[key] = row[key]
    return {k: v for k, v in data.items() if v}


def _preview(row, index):
    """Small readable fallback for browsers with JavaScript disabled."""
    kind, level, status = (row[k] for k in ("kind", "level", "status"))
    award = STATES["pending"] if status == "pending" else STATES["verified"]
    if level == "cn" and status != "pending":
        award = ("中国国奖已核验", "Chinese national award verified")
    if "university" in status:
        award = STATES["university"]
    badges = [KINDS[kind][index], LEVELS[level][index], award[index]]
    if "eligible" in status:
        badges.append(("可参考全文", "Eligible full text")[index])
    title = row.get("title") or ("未命名材料", "Untitled material")[index]
    info = " · ".join(row[k] for k in ("event", "track", "year", "country", "school", "award", "summary",
                                       "topics", "matched", "score", "locator", "checked_on") if k in row)
    links = []
    for key, zh, en in (("local", "本地原件", "Local file"), ("page", "材料原页", "Source page"),
                        ("proof_url", "奖项依据", "Award source")):
        if key in row:
            links.append(f'<a href="{escape(row[key])}" rel="noreferrer">{(zh, en)[index]}</a>')
    return f"""<article data-kind="{kind}" data-level="{level}" data-status="{status}">
        <p class="meta">{" · ".join(badges)}</p><h2 dir="auto">{escape(title)}</h2>
        <p>{escape(info)}</p><div class="links">{"".join(links)}</div></article>"""


def write_catalog(out: Path, rows: list[dict], language: str = "zh", *, matches=False) -> None:
    """Write a portable, paginated index in input order. No server or network requests."""
    root = Path(out).resolve()
    root.mkdir(parents=True, exist_ok=True)
    lang = "en" if language == "en" else "zh"
    index = int(lang == "en")
    paths = {}
    records = [_record(root, r, paths) for r in rows]
    payload = json.dumps(dict(rows=records, kinds=KINDS, levels=LEVELS, size=PAGE_SIZE),
                         ensure_ascii=False, separators=(",", ":"))
    # Script data is raw text in HTML. Prevent all user-controlled end tags.
    payload = payload.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")

    def tr(zh, en, tag="span", attrs=""):
        return (f'<{tag} {attrs} data-zh="{escape(zh)}" data-en="{escape(en)}">'
                f'{escape((zh, en)[index])}</{tag}>')

    def select(field, label, choices):
        options = [tr("全部", "All", "option", 'value=""')]
        for key, names in choices.items():
            if names[0] == names[1]:
                options.append(f'<option value="{escape(key)}">{escape(key)}</option>')
            else:
                options.append(tr(*names, "option", f'value="{escape(key)}"'))
        return f'<label>{tr(*label)}<select id="{field}">{"".join(options)}</select></label>'

    def values(key):
        found = {r[key] for r in records if key in r}
        return {s: (s, s) for s in sorted(found, key=str.casefold, reverse=key == "year")}

    title = ("竞赛案例库", "Competition case library")
    hint = ("搜索作品、赛事、学校或主题，多个词用空格分隔", "Search titles, events, schools or topics. Separate terms with spaces.")
    controls = "".join([
        select("event", ("赛事", "Event"), values("event")),
        select("year", ("年份", "Year"), values("year")),
        select("level", ("赛事级别", "Level"), LEVELS),
        select("status", ("核验状态", "Verification"), STATES),
    ])
    chips = "".join(f'<button value="{key}">{tr(*labels)}<b></b></button>'
                    for key, labels in {"": ("全部材料", "All materials"), **KINDS}.items())
    pager = f"""<nav class="pager" hidden>
      {tr("首页", "First", "button", f'data-delta="{-len(rows)}"')}
      {tr("上一页", "Prev", "button", 'data-delta="-1"')}
      <label>{tr("页码", "Page")} <input type="number" min="1" inputmode="numeric"></label> / <b></b>
      {tr("下一页", "Next", "button", 'data-delta="1"')}
      {tr("末页", "Last", "button", f'data-delta="{len(rows)}"')}
    </nav>"""
    preview = "".join(_preview(row, index) for row in records[:PAGE_SIZE])
    if len(rows) > PAGE_SIZE:
        preview += tr(f"启用 JavaScript 后可检索全部记录，当前显示前 {PAGE_SIZE} 条。",
                      f"Enable JavaScript to search the full library. Showing the first {PAGE_SIZE} entries.", "p")
    policy = (f"default-src 'none'; base-uri 'none'; form-action 'none'; "
              f"style-src 'sha256-{_digest(CSS)}'; script-src 'sha256-{_digest(SCRIPT)}'")
    html = f"""<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="{policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title[index]}</title><style>{CSS}</style></head><body>
<header><div><div><h1 id="title">{tr(*title)}</h1>
<p>{tr("本地检索 · 打开材料原页或奖项依据时才会联网", "Offline search · Only external source links need a connection")}</p></div>
{tr("English", "中文", "button", 'id="lang" hidden')}</div></header>
<main><section role="search" id="filters" hidden><div class="search">
<input id="q" type="search" maxlength="250" placeholder="{hint[index]}" aria-label="{hint[index]}"
 data-zh-hint="{hint[0]}" data-en-hint="{hint[1]}">{tr("重置", "Reset", "button", 'id="reset"')}</div>
<div class="controls">{controls}</div><div id="kinds">{chips}</div></section>
<div id="results"><div class="bar"><strong role="status">{tr("匹配记录", "Matches")} <span id="count">{len(rows)}</span> / {len(rows)}</strong>
<small>{tr("奖项核验与全文可用性分别标注。展示、报道和名单条目仅供核对。", "Verification covers awards. Showcases, news and list entries are for cross-checking only.")}</small></div>
<p class="empty" id="unmatched" hidden>{tr("没有符合条件的记录。请减少关键词或重置筛选。", "No matches. Try fewer terms or reset the filters.")}</p>
{"" if rows else tr("案例库暂无材料。", "No records in this library.", "p", 'class="empty"')}
{pager}<div id="list">{preview}</div>{pager}</div>
</main><script id="catalog" type="application/json">{payload}</script><script>{SCRIPT}</script></body></html>"""
    name = "case-matches.html" if matches else "index.html"
    if (root / name).is_symlink():
        raise ValueError("Catalog must stay in the library")
    (root / name).write_bytes(html.encode())
