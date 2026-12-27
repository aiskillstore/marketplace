"""Rank examples locally. A matching topic can never confer an award or elevate an excerpt."""
from __future__ import annotations

from collections import Counter
import math
from pathlib import Path
import re
import unicodedata

from auto_illustrate import fold, strings, terms
from entry_strategy import CFA_EVENT, ROUTES, choose_route, is_cfa

CHALLENGE = "“挑战杯”全国大学生课外学术科技作品竞赛"
ENTERPRISE = "“挑战杯”中国大学生创业计划竞赛"
INNOVATION = "中国国际大学生创新大赛"
CN = (CHALLENGE, ENTERPRISE, INNOVATION)
ALIASES = {
    "大模型": ["LLM", "large language model", "语言模型", "推理模型"],
    "算子优化": ["融合算子", "算子加速", "算子融合", "kernel optimization"],
    "质检": ["视觉检测", "瑕疵检测", "缺陷检测", "defect detection"],
    "热岛": ["urban heat island", "urban heat", "heat wave", "高温热浪"],
    "制冷": ["cooling", "空调", "热管理", "air conditioning", "温控"],
    "农业": ["agriculture", "farming", "农田", "农作物"],
    "农业机械": ["农业装备", "农机", "agricultural machinery"],
    "灾害": ["disaster", "防灾", "自然灾害", "emergency management", "应急管理"],
    "洪水": ["floods", "内涝", "洪涝", "flood"],
    "旅游": ["宿泊", "tourism", "住宿", "travel"],
    "女性议员": ["女性議員", "women in politics", "性别代表性"],
    "机器人": ["robotics", "爬壁", "robot", "机械臂"],
    "人工智能": ["artificial intelligence", "ai", "机器学习", "machine learning"],
    "老龄化": ["ageing", "aging", "衰老"],
    "转基因": ["gmos", "genetically modified"],
    "光伏": ["solar panels", "photovoltaic"],
}
GENERIC = set("竞赛 大赛 获奖 优秀 项目 全国 大学 学生 中国 国际 创业 作品 建模 计划 申请 申报 解决 高效 发展 机制 实现 应用 研究 技术 方案 基于 提升 通过 工程 创新 技术 关键 创意 analysis approach paper project impact design university competition winning challenge data industry".split())


def event_group(event):
    label = unicodedata.normalize("NFKC", event or "").casefold()
    if any(x in label for x in ("互联网+", "互联网＋", "国际大学生创新大赛", "国创赛", "international college students’ innovation")):
        return {INNOVATION}
    if "小挑" in label or ("挑战杯" in label and ("创业计划" in label or "创业赛" in label)):
        return {ENTERPRISE}
    if "大挑" in label or "揭榜挂帅" in label or ("挑战杯" in label and ("课外" in label or "学术" in label)):
        return {CHALLENGE}
    if "挑战杯" in label:
        return {CHALLENGE, ENTERPRISE}
    if label.strip() in {"m3", "m3 challenge", "mathworks math modeling challenge"}:
        return {"MathWorks Math Modeling Challenge"}
    if is_cfa(label):
        return {CFA_EVENT}
    return {fold(event)} if event else set()


def alias_terms(extra=None):
    groups = {**ALIASES, **(extra or {})}
    return {fold(k): [fold(s) for s in [k, *strings(group)] if fold(s)] for k, group in groups.items() if fold(k)}


def topic_terms(text, aliases):
    return {w for w in terms(text, aliases) - GENERIC
            if len(w) < 46 and not w.isdigit() and not re.search(r"[的与及将为和在了对下]", w[:2])}


def body_terms(path: Path):
    """Keep frequent non-verbatim terms only. The private index never enters the skill package."""
    if path.suffix == ".pdf":
        import pymupdf
        with pymupdf.open(path) as doc:
            chunks = [doc[i].get_text()[:6000] for i in range(min(16, len(doc)))]
    else:
        from docx import Document
        chunks = [p.text[:2000] for p in Document(path).paragraphs[:300]]
    frequencies = Counter()
    aliases = alias_terms()
    for text in chunks:
        frequencies.update(sorted(topic_terms(text, aliases)))
    return [word for word, count in frequencies.most_common(150) if count >= 2]


def readable_terms(row, spec, options):
    """Show meaningful phrases instead of the overlapping character pairs used for scoring."""
    terms_found = row["matched"]
    title = fold(row["title"])
    tags = [fold(s) for s in row.get("topics", [])]
    query = fold(" ".join([spec.get("title", ""), spec.get("doc_title", ""),
                           (spec.get("cover") or {}).get("title", ""), *strings(spec.get("keywords")),
                           *strings(spec.get("project_keywords")), *strings(options.get("topics")),
                           *(b.get("text", "") for b in spec.get("blocks", []))])[:40000])
    labels = {t for t in tags if t and t in query and len(t) <= 28}
    labels.update(w for w in terms_found if w in ALIASES or re.search("[a-z]", w))
    for token in re.findall(r"[\u3400-\u9fff]+", title):
        for i in range(len(token)-1):
            for size in range(min(18, len(token)-i), 1, -1):
                part = token[i:i+size]
                if part in query and (size >= 3 or part in terms_found):
                    labels.add(part)
                    break
    result = []
    for word in sorted(labels, key=lambda w: (-len(w), w)):
        if not any(word in longer for longer in result):
            result.append(word)
    return result[:8]


def rank(rows, job, spec, options):
    """Separate full entries from investigative leads. Scores are for retrieval only."""
    event = job.get("event", "")
    config = job.get("learning") or {}
    family, _, text = choose_route(event, spec, config)
    groups = event_group(event)
    if family == "general" and config.get("family", "auto") == "auto" and re.search(
            r"大模型|算子|昇腾|电路板|质检|pcb|\bllm\b", text, re.I):
        family = "engineering"
    if config.get("family", "auto") == "auto" and family == "general" and groups == {"MathWorks Math Modeling Challenge"}:
        family = "modeling"
    if config.get("family", "auto") == "auto" and family == "general":
        family = "venture" if groups in ({ENTERPRISE}, {INNOVATION}) else "science" if groups == {CHALLENGE} else family
    if family not in ROUTES:
        raise ValueError("Invalid project family")
    track = config.get("track") or ""
    levels = set(strings(config.get("levels")))
    if levels - {"national", "international", "regional", "other"}:
        raise ValueError("Unknown award level")
    countries = set(strings(options.get("countries", config.get("countries"))))
    years = set(strings(options.get("years", config.get("years"))))
    require_same = options.get("event_only") or config.get("same_event_only")
    if require_same and not groups:
        raise ValueError("Same-event matching needs an event")
    aliases = alias_terms(job.get("layout", {}).get("aliases"))
    title = " ".join([spec.get("title", ""), spec.get("doc_title", ""),
                      (spec.get("cover") or {}).get("title", ""), *strings(spec.get("keywords")),
                      *strings(spec.get("project_keywords")), *strings(options.get("topics")),
                      *(b.get("text", "") for b in spec.get("blocks", []) if b.get("type") in {"heading1", "title", "chapter_header"})])
    important = topic_terms(title, aliases)
    query = important | topic_terms(text[:40_000], aliases)
    if not groups and not query:
        raise ValueError("Specify an event, topic or project content to match")
    prepared, df = [], Counter()
    active = {k: v for k, v in aliases.items() if k in query}
    for row in rows:
        if (levels and row.get("level") not in levels or countries and row.get("country") not in countries
                or years and row.get("year") not in years):
            continue
        same = bool(event_group(row["event"]) & groups)
        if require_same and not same:
            continue
        track_same = bool(track and row.get("track") and fold(track) == fold(row["track"]))
        if track and row.get("track") and not track_same:
            continue
        fields = " ".join([row["title"], *row.get("topics", []), row.get("summary", "")])
        # No need to test aliases against every record when the project never uses them.
        main_hits = query & topic_terms(fields, active)
        body_hits = (set(row.get("_terms", [])) & query) - main_hits
        df.update(main_hits | body_hits)
        prepared.append((row, same, track_same, main_hits, body_hits))
    results = []
    for row, same, track_same, primary, secondary in prepared:
        compatible = family == row.get("family")
        if not primary and not secondary and not (same and not query):
            continue
        if not same and not primary and len(secondary) < 2:
            continue
        if not same and important and not (important & (primary | secondary)) and len(primary) < 2:
            continue
        if not same and not row.get("eligible") and not primary:
            continue
        if (len(query) > 3 and len(primary | secondary) == 1 and
                (primary | secondary) <= {"城市", "农村", "调研", "管理", "智能", "社会", "环境", "地区", "高校", "科技", "全国", "urban"}):
            continue
        def weight(word):
            rarity = min(4.0, 1 + .5 * math.log((len(prepared)+1)/(df[word]+1)))
            return rarity * (2 if word in important else 1)
        hits = sorted(primary | secondary, key=lambda w: (-weight(w), w))
        score = round(24 * same + 9 * compatible + 6 * track_same +
                      sum(weight(w) * (3 if w in primary else 1) for w in hits[:12]), 2)
        # A cross-family match may be useful as a lead, never as a layout voter.
        usable = bool(row.get("eligible") and row.get("kind") == "fulltext" and compatible and
                      (not config.get("require_official") or row.get("proof_type") == "organizer"))
        # Older indexes may contain unsliced excerpts. Never copy those into a run.
        safe_study = row.get("kind") == "deck" or (row.get("kind") in {"excerpt", "speech"}
                     and row.get("span") and row.get("source_sha256"))
        results.append(dict(row, score=score, matched=hits[:10], same_event=same,
                            same_family=compatible, selected_for_learning=usable,
                            selected_for_study=bool(row.get("study_ready") and safe_study and compatible and
                                (not config.get("require_official") or row.get("proof_type") == "organizer"))))
    results.sort(key=lambda r: (not r["same_event"], -r["score"], not r.get("verified"),
                                -int(r.get("year") or 0), r["id"]))
    return family, results
