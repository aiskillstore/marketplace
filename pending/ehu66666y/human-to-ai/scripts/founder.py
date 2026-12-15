"""Start without a company. Convert a confirmed, bounded pilot into a private case."""
import argparse
import json
import sys
from pathlib import Path
from handoff import check, fields, identifier, instant, load, require, string

KEYS = "id buyer problem reach result limit acceptance channel price variable fixed minutes budget_minutes"


def start():
    return {"format": "founder/1", "business": None, "people": None, "strengths": [],
            "options": [], "selected": None, "proof": [], "pilot": None}


def validate(d):
    fields(d, " ".join(start()))
    require(d["format"] == "founder/1", "unsupported founder file")
    if d["business"] is not None:
        identifier(d["business"])
    if d["people"] is not None:
        require(type(d["people"]) is int and 1 <= d["people"] <= 5, "1 to 5 people")
    for key in ("strengths", "options", "proof"):
        require(type(d[key]) is list, "expected list")
    for skill in d["strengths"]:
        string(skill)
    opts = {}
    for o in d["options"]:
        fields(o, KEYS)
        k = identifier(o["id"])
        require(k not in opts, "duplicate option")
        for field in "buyer problem result limit acceptance channel".split():
            string(o[field])
        for field in "reach price variable fixed minutes budget_minutes".split():
            n = o[field]
            require(n is None or (type(n) is int and 0 <= n <= 10**10), "nonnegative number or null expected")
        require(o["minutes"] != 0, "per-order time cannot be zero")
        opts[k] = o
    if d["selected"] is not None:
        require(identifier(d["selected"]) in opts, "no matching option")
    used = set()
    for p in d["proof"]:
        fields(p, "option type ref")
        require(identifier(p["option"]) in opts, "invalid proof option")
        require(string(p["type"]) in ("incident", "sample", "objection", "interest"), "invalid proof type")
        ref = string(p["ref"]).casefold()
        require(ref not in used, "duplicate proof")
        used.add(ref)
    if d["pilot"] is not None:
        p = d["pilot"]
        fields(p, "option party id accepted_at due ref confirmed")
        require(identifier(p["option"]) == d["selected"], "pilot and selected offer differ")
        identifier(p["party"])
        identifier(p["id"])
        require(instant(p["due"]) > instant(p["accepted_at"]), "check due date")
        string(p["ref"])
        require(type(p["confirmed"]) is bool, "confirmed must be boolean")
    return opts


def economics(o):
    unit = None if None in (o["price"], o["variable"]) else o["price"] - o["variable"]
    limit = None if None in (o["budget_minutes"], o["minutes"]) else o["budget_minutes"] // o["minutes"]
    cover = None if unit is None or unit <= 0 or o["fixed"] is None else (o["fixed"] + unit - 1) // unit
    reason = []
    if unit is None or cover is None or limit is None:
        reason.append("成本或产能未算清" if unit is None or unit > 0 else "单份不能贡献正额")
    if limit == 0:
        reason.append("时间不够做一单")
    if limit is not None and cover is not None and limit < cover:
        reason.append("可交付量不足以覆盖固定支出")
    return {"contribution_cents": unit, "units_to_cover_fixed": cover,
            "max_by_time": limit, "issues": reason, "demand_verified": False}


def team(n):
    if not n:
        return {"ask": "先由你独立试做，还是已经有能一起交付的伙伴？"}
    human = ["创始人负责客户、承诺、资金和最终验收"]
    human += ["交付与现场", "跟单与客户反馈", "供应与排期", "质量复核与异常登记"][:n - 1]
    return {"people": human, "fallback": "没有独立替补时限量接单，明确外部支持与停单条件",
            "ai_drafts": ["整理访谈证据与反例", "报价和变更对照", "制作交付清单及差异表", "归集回执与复盘"],
            "verify": "逐项确认真人具备时间、资质和权限。未单独分配的环节由创始人决定如何承接。"}


def questions(o):
    return [f"最近一次碰到“{o['problem']}”是什么时候？",
            "当时怎么解决，花了谁多少时间或费用？", "哪一步最容易出错，后果是什么？",
            "最后谁决定接受结果，谁决定花钱？",
            f"能否用一份脱敏材料试做“{o['result']}”，由谁按什么标准检查？"]


def run(cmd, d):
    opts = validate(d)
    if cmd == "team":
        return team(d["people"])
    if cmd == "choose":
        ranks = []
        for key, opt in opts.items():
            facts = [p for p in d["proof"] if p["option"] == key]
            ranks.append({"id": key, "reachable": opt["reach"], "incidents": sum(p["type"] == "incident" for p in facts),
                          "objections": [p["ref"] for p in facts if p["type"] == "objection"],
                          "issues": economics(opt)["issues"]})
        return {"interview_order": sorted(ranks, key=lambda r: (not r["reachable"], -r["incidents"], -(r["reachable"] or 0))),
                "rule": "先找能接触且有实际问题记录的人访谈。排序不代表商机成立，需检查反例。"}
    o = opts.get(d["selected"])
    if cmd == "next":
        if not d["strengths"] and not opts:
            return {"stage": "起步", "ask": "最近别人找你帮忙解决过什么事？没有也可以说说你最熟悉哪种日常工作。"}
        if not o:
            return {"stage": "选题", "next": "从熟悉的工作提出几种可接触对象，先选一项能拿到实际例子的麻烦。"}
        if d["pilot"] and d["pilot"]["confirmed"]:
            return {"stage": "已有承诺", "next": "核对承诺和交付限制后建立跟单，遇到缺口立即找负责人。", "issues": economics(o)["issues"]}
        facts = {p["type"] for p in d["proof"] if p["option"] == o["id"]}
        if not o["reach"] and not facts:
            return {"stage": "找入口", "next": "从公开行业活动或熟人介绍找愿意谈真实经历的人，先不花钱投放。"}
        if "incident" not in facts:
            return {"stage": "访谈", "ask": questions(o)[0]}
        if "sample" not in facts:
            return {"stage": "试做", "next": o["result"], "acceptance": o["acceptance"]}
        if "objection" in facts:
            return {"stage": "复核反例", "next": "按反馈缩小范围或另建方案。不要删除反例。"}
        if economics(o)["issues"]:
            return {"stage": "核算", "next": economics(o)["issues"]}
        return {"stage": "等待书面范围", "next": "给出试单草稿，由人确认双方接受的交付、期限、报价和例外。未收到承诺不能建成正式单。"}
    require(o is not None, "select an option first")
    if cmd == "interview":
        return questions(o)
    if cmd == "economics":
        return economics(o)
    if cmd == "offer":
        return {"mode": "draft", "to": o["buyer"], "problem": o["problem"], "deliver": o["result"],
                "excludes": o["limit"], "approval_test": o["acceptance"], "price_cents": o["price"],
                "channel": o["channel"], "due": d["pilot"]["due"] if d["pilot"] else None, "send": False}
    require(cmd == "open" and d["business"] and d["pilot"] and d["pilot"]["confirmed"],
            "no verified agreement; do not invent an order")
    p = d["pilot"]
    require(p["id"] not in ("FollowUp", "OfferNote"), "reserved ID")
    require(o["price"] is not None, "confirm the agreed price first")
    doc = {"format":"human-to-ai/1", "business":d["business"], "as_of":p["accepted_at"],
           "scope":"首单按一项交付登记，不代表已到账或已交付。范围外：" + o["limit"],
           "events":[{"id":p["id"], "kind":"case", "ref":p["ref"], "at":p["accepted_at"], "party":p["party"],
                      "label":o["result"], "qty":1, "unit":"项"},
                     {"id":"OfferNote", "kind":"note", "ref":p["ref"], "at":p["accepted_at"], "case":p["id"],
                      "text":f"本次试单约定价 {o['price']} 分。收付款状态另查。"},
                     {"id":"FollowUp", "kind":"task", "ref":p["ref"], "at":p["accepted_at"], "case":p["id"],
                      "key":p["id"]+".review", "text":"确认交付条件并按此验收：" + o["acceptance"],
                      "owner":"创始人", "due":p["due"]}]}
    check(doc)
    return doc


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices="start choose interview offer economics team next open".split())
    parser.add_argument("file", nargs="?")
    parser.add_argument("--out", type=Path)
    a = parser.parse_args()
    try:
        require((a.command == "start") == (a.file is None), "start takes no file; other commands require one")
        result = start() if not a.file else run(a.command, load(a.file))
        data = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if a.out:
            require(a.out.suffix.lower() == ".json", "only new JSON files")
            with a.out.open("x", encoding="utf8") as output:
                output.write(data)
        else:
            sys.stdout.buffer.write(data.encode())
    except (OSError, ValueError, RecursionError) as error:
        print("STOP:", error, file=sys.stderr)
        sys.exit(2)
