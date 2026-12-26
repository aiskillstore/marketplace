"""Compare local award entries. Derive a writing plan and free-layout defaults, never sample prose."""
from __future__ import annotations

from collections import Counter
from copy import deepcopy
from datetime import date
import hashlib
import json
from pathlib import Path
import re
from statistics import median

from acquire_materials import safe_page
from auto_illustrate import fold, strings, terms
from winner_profile import profile


# These are editorial starting points, never official weights or inferred award causes.
ROUTES = {
    "modeling": ("数模与数据挑战", r"統計データ分析コンペティション|数[学据]建模|数学模型|建模竞赛|预测模型|数据挑战|\b(?:mcm|icm|cumcm|m3 challenge|math(?:ematical)? model(?:ing|ling)|kaggle|data challenge)\b",
                 "summary problem context method results validation limits conclusion",
                 "chart plot map", "academic_blue", "先交代指标和基线。把误差、敏感性和模型失效条件放在结论旁。"),
    "engineering": ("工程与原型", r"工程设计|机械|机器人|样机|硬件|电路|工位|传感器|装配|结构设计|\b(?:robotics?|engineering|mechanical|hardware|prototype)\b",
                    "problem gap design method validation results limits impact",
                    "diagram photo flow", "academic_blue", "沿故障、结构改动、同条件试验和限制展开。标清部件与试验记录的对应关系。"),
    "science": ("实验与研究", r"对照组|科研|实验|研究论文|样本量|统计分析|论文竞赛|\b(?:experiment|research|paper competition|science fair|hypothesis)\b",
                "summary context gap method results validation discussion limits conclusion",
                "plot chart diagram", "academic_blue", "从可检验的问题出发，交代样本、对照和方法，分开观察、解释与外推。"),
    "venture": ("创业与商业", r"创业|融资|商业计划|商业模式|毛利|客户|营收|财务分析|现金流|估值|cfa institute research challenge|equity research|cash flow|valuation|\b(?:startup|entrepreneurship|business plan|unit economics|customers?)\b",
                "problem gap design validation results feasibility impact limits",
                "photo chart flow", "innovation_red", "先说明谁因什么付费。按同一口径比较替代方案、交付成本和已验证订单。"),
    "public": ("公益与社会实践", r"公益|乡村振兴|社区服务|社会实践|志愿服务|社会创新|\b(?:community service|social impact|public service|volunteer)\b",
               "context problem design method results impact feasibility limits",
               "map photo chart", "eco_teal", "交代受益群体与起点，区分服务人次和实际变化，说明后续维护责任。"),
    "design": ("设计与作品集", r"工业设计|视觉传达|作品集|建筑设计|设计大赛|产品设计|用户体验|\b(?:portfolio|industrial design|design award|architecture|ux design)\b",
               "context problem design method validation results impact",
               "photo diagram", "eco_teal", "沿使用场景、设计取舍和迭代证据展开。主图解释关键决定，细节图解释变化。"),
    "writing": ("写作与论辩", r"征文|写作比赛|辩论|文学|诗歌|演讲比赛|\b(?:essay|debate|poetry|creative writing)\b",
                "context problem gap discussion conclusion", "", "academic_blue",
                "保留作者声音。用具体细节支撑观点，在关键转折处回应最强反例。默认不配图库图。"),
    "general": ("综合评审", r"(?!)", "problem context design method results validation limits impact",
                "diagram chart photo", "eco_teal", "先明确评委要判断的事，再给对应证据和适用边界。"),
}
PURPOSE = {
    "summary": ("摘要", "一句话说清问题、方法和证据允许的结论。", r"摘要|abstract|summary"),
    "problem": ("问题", "谁在什么条件下遇到了什么困难？给出可观察的起点。", r"问题|需求|痛点|problem|need"),
    "context": ("背景", "只保留解释本题边界的场景和先决条件。", r"背景|引言|context|introduction"),
    "gap": ("已有方案的缺口", "在同一口径下指出现有做法失效的情形。", r"不足|痛点|现状|缺口|gap|related work"),
    "method": ("方法", "说明输入、操作步骤和可复核的输出。", r"方法|模型|试验设计|method|model"),
    "design": ("设计", "把每项改动对应到一个已知约束，解释为什么这样选。", r"设计|方案|原型|结构|design|solution"),
    "results": ("结果", "报告原始量、单位、比较对象和观察窗口。", r"结果|成果|成效|实测|result|findings"),
    "validation": ("验证", "在相同条件下与基线对照，说明误差与反例。", r"验证|敏感性|检验|测试|validation|evaluation|sensitivity"),
    "impact": ("影响", "分清已经观察到的变化和预期收益。", r"效益|影响|价值|impact"),
    "feasibility": ("可行性", "说明成本、资源、责任人和兑现条件。", r"可行|成本|落地|feasibility|cost"),
    "discussion": ("讨论", "指出另一种可能的解释，以及区分两者所需的证据。", r"讨论|论证|discussion"),
    "limits": ("局限", "明确在哪些人群、样本或条件下还不能外推。", r"局限|限制|不足|展望|limitation|weakness"),
    "conclusion": ("结论", "回到赛题，给出证据所能支持的判断。", r"结论|结语|总结|conclusion"),
    "references": ("文献", "回到原始来源并给出定位。", r"参考文献|references"),
    "appendix": ("附录", "只放规则允许且有正文引用的材料。", r"附录|appendix"),
}
PROOF = {"results", "validation", "impact", "feasibility"}
VISUALS = {"map": "地图", "chart": "比较图", "plot": "曲线或散点图", "diagram": "结构示意",
           "photo": "现场或实物图", "flow": "流程图"}
LEVELS = {"national", "international", "regional", "other"}
CFA_EVENT = "CFA Institute Research Challenge"


def is_cfa(event):
    return bool(re.search(r"\bcfa(?: institute)? research challenge\b", fold(event)))


def purpose(block):
    if block.get("purpose"):
        if block["purpose"] not in PURPOSE:
            raise ValueError("Unknown section purpose")
        return block["purpose"]
    if block.get("type") in {"chapter_header", "heading1", "heading2", "heading3", "title"}:
        return next((k for k, (_, _, rx) in PURPOSE.items() if re.search(rx, block.get("text", ""), re.I)), "")
    return ""


def choose_route(event, spec, config):
    """Event and stated judging criteria outweigh repeated words in a project description."""
    requested = config.get("family", "auto")
    if requested not in {*ROUTES, "auto"}:
        raise ValueError("Unknown learning.family")
    topics = " ".join([spec.get("title", ""), *strings(spec.get("keywords")),
                       *(b.get("text", "") for b in spec.get("blocks", []))])
    cues = [event, " ".join(strings(config.get("criteria"))), topics[:40_000]]
    signals = {}
    for key, (_, pattern, *_) in ROUTES.items():
        signals[key] = sum(w * min(3, len(set(re.findall(pattern, s.casefold()))))
                           for w, s in zip((10, 4, 1), cues))
    # The proper name is more specific than the generic word "research".
    if is_cfa(event):
        signals["venture"] = max(10, signals["venture"])
        best = "venture"
    else:
        best = max(signals, key=signals.get)
    family = requested if requested != "auto" else best if signals[best] else "general"
    return family, signals, topics


def checked_record(record, row):
    """A person or host agent checks the award. Code checks binding, not historical truth."""
    if not record or record.get("verified") is not True or record.get("sha256") != row["sha256"]:
        return False
    try:
        date.fromisoformat(record.get("checked_on", ""))
    except (TypeError, ValueError):
        return False
    if not (record.get("level") in LEVELS and record.get("family") in ROUTES and
            all(isinstance(record.get(k), str) and record[k].strip()
                for k in ("event", "award", "locator", "year"))):
        return False
    return (bool(safe_page(record.get("proof_url"))) and bool(re.fullmatch(r"\d{4}", record["year"]))
            and (not row.get("year") or str(row["year"]) == record["year"]))


def material_kind(record, fmt):
    """Only legacy DOCX checks imply a manuscript. PDF can also be a slide deck."""
    return record.get("kind", {"docx": "fulltext", "pptx": "deck"}.get(fmt, "unknown"))


def confirm_visuals(metrics, rec):
    """Apply host visual observations at an existing, unambiguous caption only."""
    examples = metrics["visuals"].get("examples", [])
    for check in rec.get("visual_checks", []):
        matches = [v for v in examples if v["locator"] == check.get("locator") and v["kind"] == "figure"]
        index = check.get("index", 1)
        if (check.get("type") not in VISUALS or type(index) is not int or not 1 <= index <= len(matches)
                or ("index" not in check and len(matches) != 1)):
            raise ValueError("Visual observation must match one sampled figure and supported type")
        ref = matches[index-1]
        ref.update(caption_guess=ref["type"], type=check["type"], reviewed=True)
    if rec.get("visual_checks"):
        metrics["visuals"]["types"] = list(dict.fromkeys(
            e["type"] for e in examples if e["kind"] == "figure" and e["type"] in VISUALS))


def compare(files, out, config, family, event, topics, language):
    records = config.get("verified_samples", [])
    if not isinstance(records, list) or not all(isinstance(r, dict) for r in records):
        raise ValueError("verified_samples must be a list of source checks")
    by_hash = {r.get("sha256"): r for r in records}
    if len(by_hash) != len(records):
        raise ValueError("Use one source check per original")
    eligible_levels = set(strings(config.get("levels", sorted(LEVELS))))
    if not eligible_levels or eligible_levels - LEVELS:
        raise ValueError("Unknown award level")
    compared = []
    tokens = terms(topics[:40_000], {})
    for row in files:
        if row["role"] != "winner":
            continue
        item = {"id": row["id"], "sha256": row["sha256"], "page": row.get("page", ""),
                "year": row.get("year", ""), "status": "unverified", "score": 0}
        compared.append(item)
        path = (out / row["path"]).resolve()
        if (not path.is_relative_to(out.resolve() / "files" / "winner")
                or path.stat().st_size > 25_000_000 or hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]):
            raise ValueError("Invalid award reference path or changed bytes")
        if row["format"] not in {"docx", "pdf"} or path.suffix.lower() != "." + row["format"]:
            item["status"] = "unsupported"
            continue
        rec = by_hash.get(row["sha256"])
        kind = material_kind(rec or {}, row["format"])
        if kind != "fulltext":
            if checked_record(rec, row):
                item["status"] = "separate_study" if kind in ("deck", "speech", "excerpt") else "kind_required"
            continue
        try:
            metrics = profile(path)
        except (ValueError, OSError, RuntimeError, KeyError) as exc:
            item.update(status="unreadable", error=type(exc).__name__)
            continue
        item["profile"] = metrics
        if not metrics["usable"]:
            item["status"] = "insufficient"
            continue
        if not checked_record(rec, row):
            continue
        confirm_visuals(metrics, rec)
        item["award"] = {k: rec[k] for k in ("level", "event", "award", "year", "locator", "proof_url",
                                            "checked_on", "family", "track", "proof_type") if rec.get(k)}
        if config.get("require_official") and rec.get("proof_type") != "organizer":
            item["status"] = "needs_official_record"
            continue
        if (config.get("countries") and rec.get("country") not in strings(config["countries"]) or
                config.get("years") and rec.get("year") not in strings(config["years"])):
            item["status"] = "outside_scope"
            continue
        if rec["level"] not in eligible_levels:
            item["status"] = "other_level"
            continue
        from case_match import event_group
        same_event = bool(event_group(event) & event_group(rec["event"]))
        if rec["family"] != family:
            item["status"] = "different_family"
            continue
        track = config.get("track")
        if track and rec.get("track") and fold(track) != fold(rec["track"]):
            item["status"] = "different_track"
            continue
        if config.get("same_event_only") and not same_event:
            item["status"] = "different_event"
            continue
        overlap = tokens & terms(" ".join([row.get("title", ""), *strings(rec.get("topics"))]), {})
        score = {"event": 20 if same_event else 0, "track": 5 if same_event and track and rec.get("track") else 0,
                 "topic": min(8, 2 * len(overlap)), "language": 2 if metrics["language"] == language else 0}
        item.update(status="candidate", score=sum(score.values()), components=score)
    ranked = sorted([r for r in compared if r["status"] == "candidate"],
                    key=lambda r: (-r["components"]["event"], -r["components"]["track"], -r["score"], -int(r["award"]["year"])))
    seen, unique = set(), []
    for item in ranked:
        identity = item["profile"].get("text_sha256") or item["sha256"]
        if identity in seen:
            item["status"] = "duplicate_text"
            continue
        seen.add(identity)
        unique.append(item)
    ranked = unique
    selected = []
    # Prefer the exact track, then the project topic. An unrelated essay cannot outvote a close match.
    pool = [r for r in ranked if r["components"]["event"] == ranked[0]["components"]["event"]]
    for priority in ("track", "topic"):
        closer = [r for r in pool if r["components"][priority] > 0]
        if closer:
            pool = closer
    pool_ids = {r["id"] for r in pool[:5]}
    for item in ranked:
        # A comparable same-event work takes precedence over cross-event analogies.
        if item["id"] in pool_ids:
            item["status"] = "selected"
            selected.append(item)
        else:
            item["status"] = "reserve"
    return compared, selected


MOVES = {"question": "问题", "baseline": "对照", "method": "方法", "evidence": "证据",
         "inference": "解释", "boundary": "边界"}


def recurring_moves(profiles):
    """Adjacent cues in the same section. Count distinct works, never repeated phrases."""
    support = Counter()
    for sample in profiles:
        signals = sample.get("argument_signals", [])
        pairs = set()
        for a, b in zip(signals, signals[1:]):
            if a["section"] and a["section"] == b["section"] and a["move"] != b["move"]:
                pairs.add((a["section"], a["move"], b["move"]))
        support.update(sorted(pairs))
    return [{"section": s, "from": a, "to": b, "works": n}
            for (s, a, b), n in support.most_common(12) if n > len(profiles) / 2]


def common_order(defaults, profiles):
    """Prefer majority precedence. Ties follow the task plan and cycles do not force a reorder."""
    counts = Counter(f for p in profiles for f in set(p["functions"]))
    threshold = len(profiles) // 2 + 1
    shared = [f for f in defaults if counts[f] >= threshold]
    if len(shared) < 2:
        return defaults, [], []
    votes = Counter()
    for p in profiles:
        parts = [f for f in p["functions"] if f in shared]
        votes.update((a, b) for i, a in enumerate(parts) for b in parts[i+1:])
    edges = [(a, b) for (a, b), n in votes.items() if n >= threshold]
    conflicts = [[a, b] for i, a in enumerate(shared) for b in shared[i+1:]
                 if votes[a, b] and votes[b, a]]
    remaining, ordered = shared.copy(), []
    while remaining:
        available = [k for k in remaining if not any(b == k and a in remaining for a, b in edges)]
        if not available:
            return defaults, [], conflicts
        ordered.append(available[0])
        remaining.remove(available[0])
    iterator = iter(ordered)
    order = [next(iterator) if key in shared else key for key in defaults]
    return order, ordered if edges else [], conflicts


def med(values, low, high, fallback):
    valid = [n for n in values if type(n) in (float, int) and low <= n <= high]
    return round(median(valid), 1) if valid else fallback


def visual_plan(family, profiles):
    base = ROUTES[family][3].split()
    kinds = Counter(k for p in profiles for k in set(p["visuals"]["types"]) if k in base)
    preferred = sorted(base, key=lambda k: -kinds[k])
    positions = Counter(p["visuals"]["figure_position"] for p in profiles)
    density = med([p["visuals"].get("figures_per_page") for p in profiles], 0, 6, None)
    style = Counter(p["layout"]["style"] for p in profiles)
    typical = next((key for key, n in style.most_common() if n > len(profiles) / 2), None)
    margin = {side: round(med([p["layout"].get("margins_mm", {}).get(side) for p in profiles],
                              16, 30, 20) / 10, 2) for side in ("left", "right", "top", "bottom")}
    return {"style": typical or "editorial", "preferred": preferred, "type_counts": dict(kinds), "figures_per_page": density,
            "caption_position": "above" if positions["above"] > len(profiles) / 2 else "below",
            "body_pt": round(med([p["layout"].get("body_pt") for p in profiles], 10, 12, 10.5) * 2) / 2,
            "margins_cm": margin, "theme": ROUTES[family][4],
            "depth": family in {"engineering", "design"}, "table_style": (
                "financial_ledger" if family == "venture" else "editorial_minimal" if family == "design" else "three_line")}


def arrange(blocks, order, allow):
    """Move whole unnumbered sections only for a new, explicitly movable draft."""
    if not allow:
        return blocks, "preserved"
    starts = [i for i, b in enumerate(blocks) if b.get("type") in {"heading1", "chapter_header"}]
    if not starts or starts[0] or any(b.get("type") == "page_break" or b.get("num") or b.get("fixed")
                                      or re.search(r"第.{1,4}[章节]|(?:图|表)\s*\d|(?:Fig(?:ure)?\.?|Table|Section)\s*\d",
                                                   " ".join(str(b.get(k, "")) for k in ("text", "caption")), re.I)
                                      for b in blocks):
        return blocks, "anchor_guard"
    if any(blocks[i].get("purpose") not in order or
           re.match(r"^\s*(?:\d|[一二三四五六七八九十]+[、.])", blocks[i].get("text", "")) for i in starts):
        return blocks, "anchor_guard"
    groups = [blocks[a:b] for a, b in zip(starts, starts[1:] + [len(blocks)])]
    groups.sort(key=lambda g: order.index(g[0]["purpose"]))
    return [b for g in groups for b in g], "new_draft"


def case_notes(event, family, config, topics):
    """A small source-linked reading file. Never count a reading note as a parsed full paper."""
    if (family != "modeling" or config.get("case_notes") is False
            or not re.search(r"全国大学生数学建模竞赛|\bcumcm\b", event, re.I)
            or "national" not in config.get("levels", ["national"])):
        return []
    notes = json.loads((Path(__file__).resolve().parents[1] / "references" /
                        "national-modeling.json").read_text(encoding="utf-8"))
    if config.get("track") and config["track"] != notes["track"]:
        return []
    matches = []
    for case in notes["cases"]:
        hits = [word for word in case["topics"] if word in topics]
        if hits:
            matches.append(dict(case, matched=hits, proof_url=notes["proof_url"],
                                year=notes["year"], award=notes["award"]))
    return sorted(matches, key=lambda c: -len(c["matched"]))[:2]


def check_limits(job, spec, report):
    """Flag conflicts with supplied restrictions without erasing manual work."""
    rules = (job.get("learning") or {}).get("rules", {})
    problems = []
    figures = [b for b in spec.get("blocks", []) if b.get("type") in {"diagram", "figure", "figure_pair"}]
    count = report.get("figure_count", sum(2 if b["type"] == "figure_pair" else 1 for b in figures))
    if job.get("template_fill"):
        count = len(job["template_fill"].get("figures", []))
    if (rules.get("allow_images") is False and count) or count > rules.get("max_figures", count):
        problems.append("Existing figures exceed the supplied limit")
    if not job.get("template_fill") and rules.get("allow_depth") is False and any(
            b.get("spec", {}).get("kind") in ("depth_layers", "isometric_layers") for b in figures):
        problems.append("An explicit dimensional diagram conflicts with the supplied flat-only rule")
    if rules.get("section_order") and not job.get("template_fill"):
        expected = rules["section_order"]
        actual = [purpose(b) for b in spec.get("blocks", []) if b.get("type") in ("heading1", "chapter_header")]
        known = list(dict.fromkeys(f for f in actual if f in expected))
        if known != expected:
            problems.append("Check required section sequence and any unrecognized headings")
    if "max_pages" in rules:
        if not report.get("pages"):
            problems.append("Page limit not checked. Render all pages before submission.")
        elif len(report["pages"]) > rules["max_pages"]:
            problems.append("Rendered document exceeds the supplied page limit")
    return problems


def adapt(job, spec, files, out, language):
    """Learn from bound originals, keeping all project text and manual controls separate."""
    config = job.get("learning", {})
    if not isinstance(config, dict):
        raise ValueError("learning must be an object or false")
    rules = config.get("rules", {})
    if not isinstance(rules, dict):
        raise ValueError("learning.rules must be an object")
    for key in ("max_pages", "max_figures", "min_ppi"):
        if key in rules and (type(rules[key]) is not int or rules[key] < (0 if key == "max_figures" else 1)):
            raise ValueError("Invalid rule " + key)
    for key in ("allow_images", "allow_depth", "locked_layout"):
        if key in rules and type(rules[key]) is not bool:
            raise ValueError("Invalid rule " + key)
    event = job.get("event", "")
    family, signals, topics = choose_route(event, spec, config)
    compared, selected = compare(files, out, config, family, event, topics, language)
    profiles = [s["profile"] for s in selected]
    defaults = ROUTES[family][2].split()
    order, shared, conflicts = common_order(defaults, profiles)
    if rules.get("section_order"):
        order = strings(rules["section_order"])
        if len(order) != len(set(order)) or set(order) - set(PURPOSE):
            raise ValueError("Invalid official section_order")
    art = visual_plan(family, profiles)
    notes = case_notes(event, family, config, topics)
    if notes and not profiles:
        art["preferred"] = list(dict.fromkeys(notes[0]["types"] + art["preferred"]))
    result, layout = deepcopy(spec), deepcopy(job.get("layout", {}))
    locked = bool(job.get("template_fill") or rules.get("locked_layout"))
    blocks = result.get("blocks", [])
    present = list(dict.fromkeys(f for b in blocks if (f := purpose(b))))
    plan = {"transitions": recurring_moves(profiles), "family": family, "signals": signals, "sections": order, "shared": shared, "conflicts": conflicts,
            "present": present, "review_sections": [f for f in order if f not in present],
            "observations": compared, "reading_notes": notes, "selected": [r["id"] for r in selected],
            "basis": "official" if rules.get("section_order") else "samples" if shared else "editorial",
            "sample_count": len(profiles), "design": art, "locked": locked, "order_action": "preserved",
            "warnings": [], "criteria": strings(config.get("criteria"))}
    if conflicts:
        plan["warnings"].append("样本之间存在顺序分歧，票数相同的部分沿用赛制建议。")
    if not profiles:
        plan["warnings"].append("没有可比且已核对的本地全文，版面使用赛制默认值。")
    elif len(profiles) == 1:
        plan["warnings"].append("仅有一份可比全文，观察只适用于这个样本。")
    if notes:
        plan["warnings"].append("案例笔记只覆盖注明的章节和图号，不计入全文统计。")
    if rules.get("locked_layout") and not job.get("template_fill"):
        plan["warnings"].append("版式锁定，未指定正式模板副本。仅提供分析，不按自由版式重建。")
    if not blocks or locked:
        if locked:
            layout["max_figures"] = 0
        return result, layout, plan
    result["blocks"], plan["order_action"] = arrange(blocks, order, config.get("new_draft") is True)
    result.setdefault("theme", art["theme"])
    result.setdefault("margins_cm", art["margins_cm"])
    if "body_pt" in rules:
        if type(rules["body_pt"]) not in (int, float) or not 8 <= rules["body_pt"] <= 24:
            raise ValueError("Check body_pt")
        art["body_pt"] = rules["body_pt"]
    if "margins_cm" in rules:
        margins = rules["margins_cm"]
        if not margins or set(margins) - {"top", "right", "bottom", "left"} or not all(
                type(v) in (float, int) and 0 < v <= 7 for v in margins.values()):
            raise ValueError("Supply valid page margins in centimetres")
        result["margins_cm"] = {**result["margins_cm"], **margins}
        if min(margins.values()) < 1.5:
            result["allow_narrow_margins"] = True
    layout.setdefault("depth", art["depth"])
    layout.setdefault("preferred_visuals", art["preferred"])
    layout.setdefault("caption_position", art["caption_position"])
    image_width = {"visual_led": 16.2, "text_led": 13.5, "tabular": 14}.get(
        art["style"], 16 if family in ("design", "engineering") else 14.8)
    layout.setdefault("width_cm", image_width)
    if family == "writing":
        layout.setdefault("max_figures", 0)
    elif art["figures_per_page"] is not None:
        # A conservative ceiling. Never add filler to meet an observed density.
        slots = max(1, sum(b.get("type") in {"heading1", "chapter_header", "heading2"} for b in blocks))
        layout.setdefault("max_figures", min(8, max(1, round(slots * min(1, art["figures_per_page"])))))
    if rules.get("allow_depth") is False:
        layout["depth"] = False
    if rules.get("allow_images") is False:
        layout["max_figures"] = 0
    if "max_figures" in rules:
        manual = sum(len(b["items"]) if b.get("type") == "figure_pair" else 1
                     for b in blocks if b.get("type") in {"diagram", "figure", "figure_pair"})
        layout["max_figures"] = max(0, min(layout.get("max_figures", 6), rules["max_figures"] - manual))
    if "min_ppi" in rules:
        layout["min_ppi"] = max(layout.get("min_ppi", 150), rules["min_ppi"])
    active = {}
    for b in result["blocks"]:
        kind = b.get("type", "paragraph")
        if kind in {"heading1", "heading2", "heading3", "chapter_header", "title"}:
            level = {"heading2": 2, "heading3": 3}.get(kind, 1)
            active = {k: v for k, v in active.items() if k < level}
            active[level] = purpose(b)
        if kind == "paragraph":
            if "body_pt" in rules:
                b["size"] = rules["body_pt"]
            b.setdefault("size", art["body_pt"])
            if profiles:
                b.setdefault("line_spacing", {"text_led": 1.42, "visual_led": 1.3}.get(art["style"], 1.38))
            if PROOF.intersection(active.values()) or purpose(b) in PROOF:
                b["project_only"] = True
        if kind == "table":
            b.setdefault("style", art["table_style"])
        if kind in {"diagram", "figure", "figure_pair"}:
            b.setdefault("caption_position", layout["caption_position"])
            if rules.get("allow_depth") is False:
                for item in [b, *b.get("items", [])]:
                    item["depth"] = False
        if kind == "diagram":
            graphic = b.get("spec", {})
            if (graphic.get("kind") == "isometric_layers" and layout["depth"]
                    and 2 <= len(graphic.get("layers", [])) <= 5
                    and all(l.get("motif", "plain") in {"optics", "chip", "plain", "assembly", "modules", "conveyor"}
                            for l in graphic["layers"])
                    and not b.get("fixed")):
                graphic["kind"] = "depth_layers"
    plan["applied"] = {"theme": result["theme"], "margins_cm": result["margins_cm"], "layout": layout}
    return result, layout, plan


def study_report(plan, language="zh"):
    """Build an internal editing brief with locators. No original passages or project assertions."""
    zh = language == "zh"
    def tr(cn, en):
        return cn if zh else en

    def name(key):
        return PURPOSE.get(key, (key,))[0] if zh else key

    def flow(seq):
        return " → ".join(name(key) for key in seq) or "—"

    def types(seq):
        return " / ".join(VISUALS.get(k, k) if zh else k for k in seq) or "—"

    def local(code):
        labels = {"selected": "已选用", "reserve": "备选", "unverified": "待核验奖项", "insufficient": "正文不足或名单",
                  "kind_required": "待确认材料类型", "separate_study": "演示、讲稿或节选，单独分析",
                  "other_level": "奖项级别不符", "different_event": "其他比赛", "different_track": "组别不符",
                  "different_family": "赛制不符", "duplicate_text": "重复稿", "unsupported": "格式暂不支持",
                  "unreadable": "无法读取", "above": "上方", "below": "下方", "table": "表格",
                  "unknown": "未识别", "mixed": "混合", "illustrated": "图文结合", "text_led": "文字为主",
                  "visual_led": "以图为主", "tabular": "表格为主"}
        return labels.get(code, code) if zh else code

    family = plan["family"]
    route = ROUTES[family]
    basis = {"samples": tr("可比全文", "Matched originals"), "editorial": tr("赛制建议", "Editorial default"),
             "official": tr("给定的官方顺序", "Supplied official order")}[plan["basis"]]
    result = [tr("# 往届作品分析与本稿方案", "# Reference study and editing plan"), "",
              f"**{tr(route[0], family)}**　·　{basis}　·　{plan['sample_count']} " +
              tr("份可比全文", "matched originals"), "", "**" + flow(plan["sections"]) + "**", ""]
    if zh:
        result.extend([route[5], ""])
        result.extend([f"> {warning}" for warning in plan["warnings"]])
    else:
        result.append("Review topic fit, source evidence and current rules before using any inferred pattern.")
    if plan["locked"]:
        result += ["", tr("固定版式保留原貌。仅用下方观察复核论证和证据。",
                          "Layout locked. Use the observations only for reviewing arguments and evidence.")]
    if plan["order_action"] == "anchor_guard":
        result += ["", tr("原稿存在固定位置或未明确的章节，已保留原顺序。",
                          "Anchors or ambiguous headings found. Original order retained.")]
    if plan["shared"]:
        result += ["", tr("根据共同章节推荐的顺序", "Proposed order for shared sections") + "　" + flow(plan["shared"])]
    for left, right in plan["conflicts"][:4]:
        result += ["", tr("原稿顺序有分歧", "Order varies") + f"　{name(left)} / {name(right)}"]
    if plan["transitions"]:
        result += ["", tr("### 同节中相邻的论证线索", "### Adjacent cues in one section"), ""]
        for pair in plan["transitions"][:5]:
            a, b = pair["from"], pair["to"]
            names = f"{MOVES[a]} → {MOVES[b]}" if zh else f"{a} → {b}"
            result.append(f"- {name(pair['section'])} · {names}　({pair['works']}/{plan['sample_count']})")
        result += ["", tr("这是原稿中的用词线索。回到对应页核对论证关系，再把本项目证据填入合适的位置。",
                          "Check the context on the cited pages before adopting the sequence.")]
    if plan["criteria"]:
        result += ["", tr("优先核对的评分项", "Judging criteria to check") + "　" + " / ".join(plan["criteria"])]
    result += ["", tr("## 逐节检查", "## Section review"), "",
               tr("未识别到标题时先回查正文，不能凭空补数据。", "Check the body before assuming a heading is missing."), ""]
    for key in plan["sections"]:
        target = tr("已定位", "located") if key in plan["present"] else tr("待查", "check")
        result.append(f"- **{name(key)}** · {target}　" + (PURPOSE[key][1] if zh else ""))
    result += ["", tr("## 图文安排", "## Visual plan"), ""]
    art = plan["design"]
    if not plan["locked"]:
        if art["type_counts"]:
            result.append(tr("在样本中识别到的适用图种与篇数", "Relevant visual types by work") + "　" +
                          " / ".join(types([typ]) + f" × {count}" for typ, count in sorted(art["type_counts"].items())))
            result.append("")
        applied = plan.get("applied", {})
        layout = applied.get("layout", {})
        result += [tr("优先图种", "Visual priority") + "　" + types(layout.get("preferred_visuals", art["preferred"])),
                   "", tr("正文建议字号", "Suggested body size") + f"　{art['body_pt']} pt　·　" +
                   tr("图题位置", "Caption") + "　" + local(layout.get("caption_position", art["caption_position"])),
                   "", tr("只有与段落主题匹配时才配图。验证、结果和影响段落仅使用团队原件。",
                          "Match the paragraph first. Use project originals for claims and outcomes.")]
    for note in plan["reading_notes"]:
        result.extend(["", f"### {note['year']} · {note['id']} · {note['award']}", "",
                       f"[展示页]({note['page']}) · [原稿]({note['paper']}) · [名单]({note['proof_url']})",
                       "", note["locator"] + "。阅读范围为" + note["reading"] + "。", "",
                       "相关内容为" + "、".join(note["matched"]) + "。", "", note["logic"], "", note["visual"]])
    if plan["observations"]:
        result += ["", tr("## 原件复核", "## Source checks"), ""]
    for obs in plan["observations"]:
        award = obs.get("award", {})
        info = obs.get("profile", {})
        label = str(obs["id"])
        if obs.get("page"):
            label = f"[{label}]({obs['page']})"
        result.extend([f"### {label} · {local(obs['status'])}", ""])
        if award:
            result.extend([f"{award['event']} · {award['year']} · [{award['award']}]({award['proof_url']})",
                           "", award["locator"], ""])
        if info.get("reasons"):
            result.extend([", ".join(info["reasons"]), ""])
        if not info.get("usable"):
            continue
        appearance, visual = info["layout"], info["visuals"]
        result.extend([flow(info["functions"]), "",
                       f"{local(appearance['style'])} · {appearance.get('body_pt') or '—'} pt · " +
                       f"{visual['figure_captions']} " + tr("个图题", "figure captions") +
                       f" · {visual['table_captions']} " + tr("个表题", "table captions") +
                       " · " + types(visual["types"]), ""])
        snippets = {}
        for signal in info.get("argument_signals", []):
            key = signal["section"]
            if key and len(snippets.setdefault(key, [])) < 4:
                snapshots = snippets[key]
                cue = MOVES[signal["move"]] if zh else signal["move"]
                if not snapshots or snapshots[-1][1] != cue:
                    snapshots.append((signal["locator"], cue))
        for key, links in [(k, s) for k, s in snippets.items() if len(s) > 1][:3]:
            result += [name(key) + "　" + " → ".join(f"{move} ({page})" for page, move in links), ""]
        if info["format"] == "pdf":
            result.append(tr("抽读页数", "Pages sampled") + f"　{len(info['sampled_pages'])}/{info['pages']}")
        for cue in info.get("sections", [])[:6]:
            result.append(f"- {cue['locator']} · {name(cue['function'])}")
        for hit in visual.get("examples", [])[:4]:
            result.append(f"- {hit['locator']} · {name(hit.get('function') or '—')} · " +
                          local(types([hit["type"]])) + " · " + local(hit["position"]) +
                          (tr(" · 已看图", " · visually checked") if hit.get("reviewed") else ""))
        result.append("")
    result += [tr("这些观察用于改稿，无法说明获奖原因。原文、数据、图片及个人身份均不得移作本项目成果。",
                  "Patterns do not establish why a paper won. Never transfer claims or images as project evidence.")]
    return "\n".join(result).strip() + "\n"
