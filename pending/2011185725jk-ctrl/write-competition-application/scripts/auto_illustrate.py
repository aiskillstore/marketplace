"""Place eligible local images by section keywords. No network or image I/O."""
from __future__ import annotations

import argparse
from copy import deepcopy
import json
import math
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import unicodedata


HEADINGS = {"title": 1, "chapter_header": 1, "heading1": 1, "heading2": 2, "heading3": 3}
HAN = r"\u3400-\u9fff"
GENERIC = set("""
the and for with this our are has have were that from into its how using used through over improve
was will which they their below about when where these those can can be than for more under between
of data team result results impact design analysis project research test work competition innovative
innovation plan problem development field report photo example background illustration solution
product market model system technology application study experiment validation image case chart figure
项目 团队 技术 本次 研究 作品 设计 结果 使用 系统 数据 通过 现场 背景 方案 社会 问题
需求 分析 测试 成果 提升 以及 改进 应用 效果 创新 本项 介绍 实践 说明 展示 图片 照片
产品 发展 示意 报告 验证 进行 我们 主要 情况 价值 当前 场景 对比 相关 实现 市场 针对
""".split())
STOP_CN = re.compile("|".join(sorted(s for s in GENERIC if re.search(f"[{HAN}]", s))))
PROOF = re.compile(
    r"本团队|团队成员|本项目|我[们校]|实拍|原型|样机|实测|实证|验证结果|测试结果|实验结果|"
    r"试点|签约|获奖|证书|订单|回款|营收|附件佐证|"
    r"\b(our|prototype[s]?|test results|field trials?|pilot results|evidence|awards?|certificates?|revenue)\b",
    re.I,
)


def fold(text):
    text = unicodedata.normalize("NFKC", text or "").casefold()
    return " ".join(re.findall(r"[^\W_]+", text))


def contains(text, phrase):
    if re.search(f"[{HAN}]", phrase):
        return phrase.replace(" ", "") in text.replace(" ", "")
    return f" {phrase} " in f" {text} "


def terms(text, aliases):
    """Word boundaries for English and character pairs for unsegmented Chinese."""
    text = fold(text)
    tokens = set()
    for word in re.findall(f"[{HAN}]+|[^\\W_{HAN}]+", STOP_CN.sub(" ", text)):
        if re.match(f"[{HAN}]", word):
            tokens.update(word[i:i+2] for i in range(len(word)-1))
        elif (len(word) > 2 or word in ("ai", "uv", "vr", "3d")) and not word.isnumeric() and word not in GENERIC:
            tokens.add(word[:-1] if word.endswith("s") and not word.endswith(("ss", "is")) else word)
    tokens -= GENERIC
    for key, group in aliases.items():
        if any(contains(text, phrase) for phrase in group):
            tokens.add(key)
    return tokens


def strings(value):
    if value is None:
        return []
    if not isinstance(value, list) or not all(isinstance(s, str) for s in value):
        raise ValueError("Expected an array of keywords")
    return value


def identities(row):
    return {(key, str(row[key]).replace("\\", "/").casefold())
            for key in ("id", "path", "sha256") if row.get(key)}


def sections(blocks, reserved):
    """Keep manually illustrated sections intact and respect disabled parent headings."""
    heading, paragraphs, levels, occupied = {}, [], {}, False
    result = []
    for index, block in enumerate(blocks):
        kind = block.get("type", "paragraph")
        if kind in HEADINGS:
            if paragraphs and not occupied:
                result.append((heading, paragraphs))
            level = HEADINGS[kind]
            levels = {k: v for k, v in levels.items() if k < level}
            levels[level] = block.get("illustrate") is False
            heading, paragraphs, occupied = block, [], False
        elif kind in ("figure", "figure_pair", "diagram"):
            occupied = True
            for item in block.get("items", [block]):
                reserved.update(identities(item))
        elif kind == "paragraph" and not any(levels.values()) and block.get("illustrate") is not False:
            if block.get("text", "").strip():
                paragraphs.append((index, block))
    if paragraphs and not occupied:
        result.append((heading, paragraphs))
    return result


def positive(value):
    if type(value) not in (int, float) or not math.isfinite(value) or value <= 0:
        raise ValueError("Dimensions and resolution must be positive finite numbers")
    return value


def fit(row, spec, width, height, ppi):
    w, h = positive(row["width"]), positive(row["height"])
    # Mirror the renderer's longest-side cap. Never invent pixels for a small original.
    limit = spec.get("max_image_px", 2200)
    scale = min(1, limit / max(w, h)) if limit else 1
    px = min(math.floor(w * scale), math.floor(h * scale) * w/h)
    cm = math.floor(100 * min(width, height*w/h, px*2.54/ppi)) / 100
    if cm < 2.5 or cm*h/w < 1.5:
        return None
    return cm, round(cm*h/w, 2), math.floor(px*2.54/cm)


VISUAL_TYPES = {
    "map": r"地图|分布图|地形图|\bmap\b",
    "chart": r"柱状|饼图|条形图|\bchart\b",
    "plot": r"折线|散点|曲线|\b(?:plot|curve|graph)\b",
    "flow": r"流程|步骤|\b(?:flow|flowchart|workflow)\b",
    "diagram": r"结构|示意|原理|\b(?:diagram|schematic)\b",
    "photo": r"照片|实拍|现场|\b(?:photo|photograph)\b",
}


def visual_type(text, usage):
    return next((name for name, rx in VISUAL_TYPES.items() if re.search(rx, text, re.I)),
                "diagram" if usage == "diagram" else "unknown")


def illustrate(spec: dict, images: list[dict], options: dict | None = None) -> tuple[dict, list[dict]]:
    """Return a fresh build spec and an ordered log of placements, indexed to the input."""
    options = options or {}
    out = deepcopy(spec)
    blocks = out["blocks"]
    for block in blocks:
        if block.get("type") == "title":
            block["type"] = "heading1"
    maximum = options.get("max_figures", 6)
    if type(maximum) is not int or maximum < 0:
        raise ValueError("max_figures must be a nonnegative integer")
    if maximum == 0 or spec.get("illustrate") is False:
        return out, []
    width = positive(options.get("width_cm", 15))
    height = positive(options.get("max_height_cm", 10))
    ppi = positive(options.get("min_ppi", 150))
    exclude = [fold(s) for s in strings(options.get("exclude")) if fold(s)]
    aliases = {fold(key): [fold(s) for s in [key, *strings(group)] if fold(s)]
               for key, group in options.get("aliases", {}).items() if fold(key)}
    project = terms(" ".join([spec.get("title", ""), spec.get("doc_title", ""),
                              (spec.get("cover") or {}).get("title", ""),
                              *strings(spec.get("keywords")), *strings(spec.get("project_keywords"))]), aliases)
    preferences = strings(options.get("preferred_visuals"))
    reserved, candidates = set(), []
    slots = sections(blocks, reserved)
    for row in images:
        if (row.get("eligible") is not True or row.get("role") != "image"
                or row.get("usage") not in ("project", "diagram", "background")
                or not row.get("id") or not (row.get("source") or "").strip()):
            continue
        path = str(row.get("path", ""))
        if path.startswith(("//", "\\\\")) or not (PurePosixPath(path).is_absolute() or PureWindowsPath(path).is_absolute()):
            continue
        caption = (row.get("caption") or row.get("title") or "").strip()
        if not caption or identities(row) & reserved:
            continue
        try:
            size = fit(row, spec, width, height, ppi)
        except (ValueError, KeyError):
            continue
        primary = " ".join([row.get("title") or "", caption, *strings(row.get("tags"))])
        desc = row.get("description") or ""
        if not size or any(contains(fold(primary + " " + desc), t) for t in exclude):
            continue
        focus = terms(primary, aliases)
        kind = visual_type(primary, row["usage"])
        bonus = 1 / (preferences.index(kind) + 1) if kind in preferences else 0
        candidates.append((row, size, caption, focus, focus | terms(desc, aliases), bonus))

    choices = []
    for slot, (heading, paragraphs) in enumerate(slots):
        section = heading.get("text", "")
        heading_terms = terms(section, aliases)
        for index, block in paragraphs:
            text = block["text"]
            body = terms(text, aliases)
            keys = terms(" ".join(strings(block.get("keywords")) or strings(heading.get("keywords"))), aliases)
            proof = block.get("project_only") or PROOF.search(section + " " + text)
            for row, size, caption, focus, all_terms, bonus in candidates:
                if proof and row["usage"] != "project":
                    continue
                matched = all_terms & (keys | heading_terms | body)
                if not matched or (keys and not keys & all_terms):
                    continue
                if not matched & focus and not keys and len(matched) < 2:
                    continue
                score = (12 * min(3, len(keys & all_terms)) + 7 * min(3, len(heading_terms & all_terms))
                         + 5 * min(4, len(body & all_terms)) + 3 * min(3, len(focus & matched))
                         + min(2, len(all_terms & project)))
                quality = row.get("quality")
                quality = quality if type(quality) in (int, float) and math.isfinite(quality) else 0
                rank = (-score, -bonus, -quality, -size[0]*size[1], index, str(row["id"]))
                choices.append((rank, slot, index, section, row, size, caption, sorted(matched)))

    language = options.get("language") or spec.get("language")
    zh = str(language).lower().startswith("zh") if language else any(
        re.search(f"[{HAN}]", b.get("text", "")) for b in blocks)
    labels = {"background": "外部背景图" if zh else "External illustration",
              "diagram": "示意图" if zh else "Schematic"}
    placed, filled = {}, set()
    for rank, slot, index, section, row, size, caption, matched in sorted(choices, key=lambda c: c[0]):
        if len(placed) >= maximum:
            break
        if slot in filled or identities(row) & reserved:
            continue
        filled.add(slot)
        reserved.update(identities(row))
        usage = row["usage"]
        prefix = labels[usage] + " · " if usage in labels else ""
        log = {"id": row["id"], "section": section, "after_block": index, "usage": usage,
               "score": -rank[0], "matched": matched, "source": row["source"], "width_cm": size[0],
               "height_cm": size[1], "effective_ppi": size[2]}
        figure = {"type": "figure", "path": str(row["path"]), "width_cm": size[0],
                  "max_height_cm": height, "caption": prefix + caption, "alt": caption,
                  "source": row["source"], "depth": bool(options.get("depth", True)),
                  "caption_position": options.get("caption_position", "below"),
                  "id": row["id"], "sha256": row.get("sha256", "")}
        placed[index] = figure, log
    for index in sorted(placed, reverse=True):
        blocks.insert(index + 1, placed[index][0])
    return out, [placed[index][1] for index in sorted(placed)]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("spec", type=Path)
    p.add_argument("images", type=Path)
    p.add_argument("--options", type=Path)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--log", type=Path, required=True)
    args = p.parse_args()
    if args.out.resolve() == args.log.resolve() or args.out.exists() or args.log.exists():
        p.error("Use two distinct new paths for --out and --log")

    def read(path):
        return json.loads(path.read_text(encoding="utf-8-sig"))

    try:
        spec, images = read(args.spec), read(args.images)
        if isinstance(images, dict):
            images = images["images"]
        result, log = illustrate(spec, images, read(args.options) if args.options else None)
        if args.spec.resolve().parent != args.out.resolve().parent:
            for block in result["blocks"]:
                if block.get("type") in ("figure", "figure_pair"):
                    for item in block.get("items", [block]):
                        item["path"] = str((args.spec.resolve().parent / item["path"]).resolve())
        for target, data in [(args.out, result), (args.log, log)]:
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open("x", encoding="utf-8") as stream:
                json.dump(data, stream, ensure_ascii=False, indent=2)
        print(f"Placed {len(log)} images. Verify relevance, permissions and page layout.")
    except (KeyError, ValueError, TypeError, AttributeError, OSError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    main()
