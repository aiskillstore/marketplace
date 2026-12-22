"""Offline profile import and evidence validation for the standalone archive."""
from __future__ import annotations

import base64
from contextlib import ExitStack, closing
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from tempfile import NamedTemporaryFile

from scripts.sanitize import scrub_secrets
from scripts.stratigraphy import RECORD, VEINS
from scripts.topics import overlay


STATE_FILE = ".inbox-autopsy-v7.json"
MATERIALS = ("agate", "slate", "quartz")
MINERALS = ("amber", "malachite", "aquamarine", "amethyst", "obsidian")
PRIVATE_KEYS = ("profile", "reviews", "focus")


def anonymous_payload(data):
    """Allow only numeric calendar metadata and generic categories into a shareable copy."""
    model = data["stratigraphy"]
    raw = base64.b64decode(model["index"], validate=True)
    packed = bytearray()
    for i, (_, seconds, primary, mask, flags, score) in enumerate(RECORD.iter_unpack(raw), 1):
        packed.extend(RECORD.pack(i, seconds // 86400 * 86400, primary, mask, flags, score))
    safe = {
        "index": base64.b64encode(packed).decode("ascii"),
        "coverage": {k: v for k, v in model["coverage"].items()
                     if k in ("discovered", "indexed_unique", "duplicates", "undated", "failed", "limited", "complete")
                     and isinstance(v, int)},
        "months": [{k: int(m[k]) for k in ("year", "month", "offset", "total")} for m in model["months"]],
        "edges": [[int(a), int(b), int(kind)] for a, b, kind in model["edges"]],
    }
    findings = [{"vein": item.get("vein") if item.get("vein") in VEINS else "",
                 "evidence": [{"index": int(e["index"])} for e in item["evidence"]]} for item in data["findings"]]
    return {"anonymous": True, "schema_version": 2, "stratigraphy": safe, "findings": findings}


def add_profile_arguments(parser):
    parser.add_argument("--profile", type=Path, help="Import local profile JSON exported from the report")


def read_object(path):
    obj = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(obj, dict):
        raise ValueError(f"{path.name} must contain a JSON object")
    return obj


def _text(value, field, limit, required=False):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValueError(f"Invalid {field} (expected text up to {limit} characters)")
    return scrub_secrets(value.strip())


def _array(raw, field):
    items = raw.get(field, [])
    if not isinstance(items, list):
        raise ValueError(f"{field} must be a JSON array")
    return items


def _group(raw, keys):
    if not isinstance(raw, dict):
        raise ValueError("Expected a group object")
    gid = raw.get("id")
    if (not isinstance(gid, str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", gid)
            or gid in {"archive", "__proto__", "prototype", "constructor"}):
        raise ValueError("Invalid group id")
    group = {"id": gid, "name": _text(raw.get("name"), "name", 100, True),
             "enabled": raw.get("enabled", True)}
    if not isinstance(group["enabled"], bool):
        raise ValueError("Expected a boolean for enabled")
    for field, options in (("material", MATERIALS), ("mineral", MINERALS)):
        if field in raw:
            if raw[field] not in options:
                raise ValueError(f"Invalid {field}")
            group[field] = raw[field]
    if "color" in raw:
        if not isinstance(raw["color"], str) or not re.fullmatch(r"#[a-fA-F0-9]{6}", raw["color"]):
            raise ValueError("Expected a hex group color")
        group["color"] = raw["color"]
    for field, limit in (("description", 1000), ("sender", 320), ("from", 10), ("to", 10)):
        group[field] = _text(raw.get(field, ""), field, limit)
    for field in ("from", "to"):
        if group[field]:
            group[field] = date.fromisoformat(group[field]).isoformat()
    if group["from"] and group["to"] and group["from"] > group["to"]:
        raise ValueError("Reversed group date range")
    group["terms"] = [_text(term, "term", 200, True) for term in _array(raw, "terms")]
    chosen = _array(raw, "keys")
    if any(not isinstance(k, str) or k.lower() not in keys for k in chosen):
        raise ValueError("Group contains a message outside this archive")
    group["keys"] = list(dict.fromkeys(k.lower() for k in chosen))
    return group


def _profile(raw, keys):
    if not isinstance(raw, dict):
        raise ValueError("Expected a profile object")
    lang = raw.get("language", "ru")
    if not isinstance(lang, str) or not re.fullmatch(r"[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*", lang):
        raise ValueError("Invalid profile language tag")
    material = raw.get("material", "agate")
    if material not in MATERIALS:
        raise ValueError("Unknown material")
    labels = raw.get("labels", {})
    if not isinstance(labels, dict):
        raise ValueError("labels must map UI strings to translations")
    labels = {_text(k, "label", 1000, True): _text(v, "translation", 2000, True) for k, v in labels.items()}
    groups = [_group(g, keys) for g in _array(raw, "groups")]
    if len({g["id"] for g in groups}) != len(groups):
        raise ValueError("Duplicate group id")
    return {"language": lang, "labels": labels, "material": material, "groups": groups,
            "request": _text(raw.get("request", ""), "request", 4000)}


def _reviews(raw, model, eligible, groups, database, source):
    if not isinstance(raw, dict):
        raise ValueError("reviews must be keyed by msg_key")
    reviews = {}
    with ExitStack() as stack:
        db = None

        def evidence(key, quote):
            nonlocal db
            if not isinstance(key, str) or key not in eligible:
                raise ValueError("Review refers to an unknown, undated, quarantined or bulk message")
            if not isinstance(quote, str) or not quote.strip() or len(quote) > 500:
                raise ValueError(f"Expected a short exact quote for {key}")
            _, subject, snippet, _ = model["letters"][eligible[key]]
            if database.is_file():
                if db is None:
                    db = stack.enter_context(closing(sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True)))
                row = db.execute("SELECT subject, clean_body, snippet FROM messages WHERE msg_key = ?", (key,)).fetchone()
                if not row or subject != row[0][:140] or snippet != row[2][:280]:
                    raise ValueError(f"Index does not match the report for {key}")
                subject, snippet = row[:2]
            if quote not in subject and quote not in snippet:
                raise ValueError(f"Quote does not match the source for {key}")
            return quote

        for key, item in raw.items():
            if not isinstance(item, dict):
                raise ValueError("Expected a review object")
            quote = evidence(key, item.get("quote"))
            memberships = _array(item, "groups")
            if any(not isinstance(g, str) or g not in groups for g in memberships):
                raise ValueError(f"Unknown review group for {key}")
            links = []
            seen = {key}
            for link in _array(item, "links"):
                if not isinstance(link, dict):
                    raise ValueError("Expected a link object")
                other = link.get("key")
                other_quote = evidence(other, link.get("quote"))
                if other in seen:
                    raise ValueError(f"Duplicate or self reference for {key}")
                seen.add(other)
                links.append({"key": other, "reason": _text(link.get("reason"), "reason", 500, True),
                              "quote": other_quote})
            reviews[key] = {"title": _text(item.get("title"), "title", 160, True),
                            "summary": _text(item.get("summary"), "summary", 1000, True),
                            "quote": quote, "action": _text(item.get("action", ""), "action", 500),
                            "links": links, "groups": list(dict.fromkeys(memberships)), "source": source}
    return reviews


def _demo(model, eligible, language):
    """Two editorial annotations for the bundled fixture, conditional on its actual text."""
    first, second = "5a97e2e8ac439b46", "637c18d14a835ed9"
    if model["coverage"].get("source") != "demo" or first not in eligible or second not in eligible:
        return {}
    a = "Давайте соберём открытый семинар по распределённой памяти и пригласим коллег из Мюнхена?"
    b = "Игорь Белов передал нам материалы вашего семинара 2022 года — хотим предложить совместный R&D-контракт"
    if a not in model["letters"][eligible[first]][2] or b not in model["letters"][eligible[second]][2]:
        return {}
    lang = language.lower().split("-")[0]
    if lang not in ("ru", "en"):
        return {}
    en = lang == "en"
    reason = ("Elena refers to the 2022 seminar materials Igor shared." if en else
              "Елена ссылается на материалы семинара 2022 года, которые передал Игорь.")
    return {
        first: {"title": "Four years later" if en else "Спустя четыре года",
                "summary": ("Igor shared the seminar materials with Krypton Lab. The company proposed a joint project."
                            if en else "Игорь передал материалы семинара в Krypton Lab. Компания предложила вам совместный проект."),
                "quote": a, "groups": ["detonators", "knowledge"],
                "links": [{"key": second, "reason": reason, "quote": b}]},
        second: {"title": "Krypton Lab proposes a joint project" if en else "Предложение от Krypton Lab",
                 "summary": ("Elena proposes a joint research contract for 2027 and asks for a call."
                             if en else "Елена предлагает совместный исследовательский контракт на 2027 год и просит созвониться."),
                 "quote": b, "groups": ["knowledge"], "links": [{"key": first, "reason": reason, "quote": a}],
                 "action": ("Check the thread for an agreed call time." if en else "Проверить, согласовали ли в переписке время звонка.")},
    }


def _save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    stream = NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False)
    temp = Path(stream.name)
    try:
        with stream:
            json.dump(data, stream, ensure_ascii=False, indent=2)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def personalize(report, workdir, *, enrichment=None, profile_path=None):
    """Overlay validated local evidence without mutating the original archive or its letters."""
    if report.get("anonymous"):
        return {k: v for k, v in report.items() if k not in PRIVATE_KEYS}
    model = report.get("stratigraphy")
    if not model:
        return report
    binary = base64.b64decode(model["index"], validate=True)
    if len(binary) != len(model["letters"]) * RECORD.size:
        raise ValueError("Calendar index and letter directory disagree")
    dated = model.get("undated_offset", sum(m["total"] for m in model["months"]))
    keys, eligible = set(), {}
    for i, (number, _, _, mask, flags, _) in enumerate(RECORD.iter_unpack(binary)):
        key = f"{number:016x}"
        keys.add(key)
        if i < dated and not (mask & 16 or flags & 66):
            eligible[key] = i
    archive = hashlib.sha256(binary).hexdigest()
    path = workdir / STATE_FILE
    saved = read_object(path) if path.is_file() else {}
    if saved.get("archive") != archive:
        saved = {}
    supplied = enrichment or {}
    values = {**report, **saved, **supplied}
    raw_profile = values.get("profile", {})
    if profile_path:
        loaded = read_object(profile_path)
        raw_profile = loaded.get("profile", loaded)
    profile = _profile(raw_profile, keys)
    groups = set(VEINS) | {g["id"] for g in profile["groups"]}
    raw_reviews = values.get("reviews", {})
    if "reviews" in saved and "reviews" not in supplied and (profile_path or "profile" in supplied):
        raw_reviews = {k: {**item, "groups": [g for g in item["groups"] if g in groups]}
                       for k, item in raw_reviews.items()}
    source = "agent"
    if ("reviews" not in values and "topics" not in supplied
            and not any(t[3] == "agent" for t in model.get("topics", []))):
        raw_reviews = _demo(model, eligible, profile["language"])
        source = "demo"
    reviews = _reviews(raw_reviews, model, eligible, groups, workdir / "index.sqlite", source)
    focus = values.get("focus", "") if "reviews" not in supplied else supplied.get("focus", "")
    focus = focus or next((k for k, review in reviews.items() if review["links"]), next(iter(reviews), ""))
    if not isinstance(focus, str) or (focus and focus not in reviews):
        raise ValueError("focus must identify a reviewed message")
    personalized = {**report, "profile": profile, "reviews": reviews, "focus": focus}
    if reviews:
        updated = dict(model)
        links = []
        for key, row in reviews.items():
            for link in row["links"]:
                a, b = sorted((eligible[key], eligible[link["key"]]))
                links.append([a, b, link["reason"], source])
        overlay(updated, links)
        personalized["stratigraphy"] = updated
    if profile_path or any(k in supplied for k in PRIVATE_KEYS):
        state = {"archive": archive, "profile": profile}
        if source != "demo" and ("reviews" in values or focus):
            state.update(reviews=reviews, focus=focus)
        _save(path, state)
    return personalized
