"""Start from one utterance. Never infer a receipt, authority or a commitment."""
import re
from datetime import datetime
from uuid import uuid4
from handoff import check, digest, identifier, instant, merge, require, string


def now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


# Matches are interview leads, never accounting entries or evidence classifications.
LEADS = (
    ("external_result", r"发没发|送没送|转没转|发过没|交没交|超时|重复|又发|再发一次|好像.{0,4}付|卡住|系统.{0,12}失败|司机.{0,12}(取过|取走|拿走|装车|拉走|接过|拿过)|已经.{0,5}(装车|发走|发过|发了|交给|送出)",
     "上次操作有没有回执？找不到的话，先不要再做一遍。", "先查原渠道的回执，保留原记录。"),
    ("changed", r"不要了|取消|退货|退款|不认|投诉|争议|改成|改了|作废|撤单|原来.*现在",
     "手边最后一次双方都认可的说法是什么？", "把原约定和后来的要求分开写，先暂停有分歧的动作。"),
    ("commitment", r"还没交|没交完|没送完|还没送|老单|还欠着货|催货|客户在等|答应.{0,8}(今天|明天|送到)",
     "之前答应的那一单，现在实际做到哪一步了？", "先保原来的承诺。没弄清已经做了多少，先不承诺新单。"),
    ("money", r"转了|收了|收钱|回款|预付|定金|订金|尾款|到账|垫|现金|欠|打款|打钱|付了|给过钱|收款码|没发票|货款|代收|账期",
     "这笔钱有写给哪一单吗？没写就先单独放着。", "钱和订单分开列，暂不催收、付款或冲账。"),
    ("source", r"供应链|供应商|工厂|缺货|供货|断货|代工|外包|熟人|档口|上家|老供|厂里|厂家|拿货|货源|批发|现调|供不|现货|先接后|代发|货代|中间商",
     "如果平时给你拿货的那个人今天不接电话，这一单卡在哪一步？", "列出唯一联络人和真实货源，未证实的备选先不算。"),
    ("arrival", r"到货|几号到|明早|今天到|明天到|送到|到仓|运费|快递|物流|明天|截止|赶得上|交期",
     "说的这个时间，是能发出、到你这里，还是到客户手里？", "把发出、到仓、客户签收三个时间分开。"),
    ("quantity", r"一件|一箱|打包|规格|每箱|一包|一斤|一吨|一批|一套|一捆|箱|扎|公斤|打样|散装",
     "你和供货人说的数量是按一样的单位算吗？", "先保留双方说的原单位，不自行换算。"),
    ("handover", r"走了|离职|请假|人没来|人不来|不在|失联|联系不上|裁员|帮工|师傅|交接|辞职|手机坏|进不去",
     "如果经手的人今天不来，哪位客户的事最先耽误？", "找公司有权使用的记录和替代联系人，不借用私人账号。"),
    ("startup", r"没客户|没有客户|没产品|没有产品|从零|从头开|想开店|想创业|自己创业|准备开张|第一次做生意|一人公司|开公司",
     "最近有人请你帮忙解决过什么事？", "先列一件能替人做的小事，做样品前找人核实需求，不先备货。"),
    ("demand", r"没生意|没订单|卖不掉|没人买|客源",
     "最近有人为同样的麻烦付过钱或花过工夫吗？", "先找一件最近发生的麻烦，别急着备货。"),
    ("deployment", r"本地模型|本地部署|上云|不出公司|离线部署|模型订阅|买服务器|买显卡",
     "手头哪些东西不能给公司外面的人看？", "先用虚构材料试，暂不买设备，也不上传原件。"),
    ("no_records", r"没.{0,3}(账本|台账|表格|分工|记录|流程|架构)|靠脑子|口头说|无从下手|从哪.{0,2}开始|不会.{0,2}(电脑|安装|打字)|只有手机",
     "今天你最怕哪件事耽误？", "像平时给熟人留话一样说就行。我先留一张能抄下来的便条。"),
)


def lead(text):
    require(type(text) is str and 0 < len(text.strip()) <= 12000, "need a short real description")
    hits = [(key, ask, safe) for key, pattern, ask, safe in LEADS if re.search(pattern, text)]
    pick = hits[0] if hits else ("unknown", "最近一次别人找你办事，你答应做到哪一步？",
                                 "先留原话，不猜数量、价格、日期或负责人。")
    route = {"startup":"founder_start","demand":"founder","deployment":"deployment"}.get(pick[0],"capture")
    return {"possible_topics": [x[0] for x in hits], "one_question": pick[1], "suggested_tool": route,
            "do_now": pick[2], "if_unknown": "不知道也能继续。只写等谁答复和接下来不会做什么。",
            "interpretation": "关键词只用来选追问，不是事实。"}


def capture(text, *, snapshot=None, case=None, source=None, at=None, topic="general",
            level="reported", replaces=None, business=None, label=None, event_id=None):
    """One record per observation. Exact duplicate recognition needs a stable event_id."""
    require(type(text) is str and len(text) <= 2000, "use one short observation per capture")
    text = string(re.sub(r"\s+", " ", text).strip())
    require(level == "reported" or source, "source reference required beyond hearsay")
    require(replaces is None or (source and level in ("checked", "document", "disputed")),
            "corrections require an identifiable source")
    at = now() if at is None else at
    instant(at)
    create = snapshot is None
    if create:
        require(replaces is None, "cannot replace a clue in an empty file")
        business = identifier(business if business is not None else "local-"+uuid4().hex[:12])
        snapshot = {"format": "human-to-ai/1", "business": business, "as_of": at,
                    "scope": "仅从本次提供的片段开始，时间为记录时间。旧单、口头约定和未交事项可能缺失。",
                    "events": []}
        targets = set()
    else:
        state = check(snapshot)
        require(business is None or business == state["business"], "different business")
        targets = set(state["matters"]) | set(state["cases"])
        if case is None and len(targets) == 1 and not label:
            case = next(iter(targets))
        require(case is not None or label, "choose a matter or label a new one")
    ref = string(source) if source is not None else "本次口述，未经核对"
    case = identifier(case) if case is not None else "M-"+uuid4().hex[:12]
    events = []
    if case not in targets:
        require(create or label, "label required for new matter")
        events.append({"id": case, "kind": "matter", "at": at, "ref": "建档-"+case,
                       "label": string(label if label is not None else "手头未结的事")})
    else:
        require(label is None, "new label would change an existing matter")
    body = {"kind": "clue", "ref": ref, "case": case, "topic": topic,
            "level": level, "text": text, "replaces": replaces}
    eid = identifier(event_id) if event_id is not None else "N-"+digest(body)[:20]
    existing = next((e for e in snapshot["events"] if e["id"] == eid), None)
    if existing:
        require({k: v for k, v in existing.items() if k not in ("at", "id")} == body, "conflicting event ID")
        return {"snapshot": snapshot, "case": case, "clue": eid, "status": "already_recorded",
                "revision": digest(snapshot), "next": lead(text)}
    events.append(dict(body, id=eid, at=at))
    if create:
        result = dict(snapshot, events=events)
    else:
        cutoff = max((snapshot["as_of"], at), key=instant)
        result = merge(snapshot, {"business": snapshot["business"], "base": digest(snapshot),
                                  "as_of": cutoff, "events": events})
    state = check(result)
    return {"snapshot": result, "case": case, "clue": eid, "status": "recorded_as_data",
            "revision": state["revision"], "next": lead(text)}


def desk(snapshot, at=None):
    state = check(snapshot)
    point = instant(snapshot["as_of"] if at is None else at)
    require(point >= instant(state["as_of"]), "use a snapshot from the requested time")
    items = []

    def add(rank, kind, case, question, action, refs):
        items.append({"priority": rank, "kind": kind, "case": case, "ask": question,
                      "safe_step": action, "refs": refs})

    for e in state["holds"].values():
        add(0, "hold", e["case"], "这件事最后是谁叫停的，有解除的记录吗？",
            "只核对暂停原因，原动作继续停着。", [e["ref"]])
    for t in state["tasks"].values():
        if t["state"] == "uncertain":
            add(0, "unknown_result", t["case"], "上一回到底办成没有，能查到回执吗？",
                "结果未知，不重复提交。", [t["last"]["ref"]])
        elif t["state"] == "draft":
            due = None if t["due"] == "unknown" else instant(t["due"])
            rank = 6 if due is None else 1 if due <= point else 3 if (due-point).total_seconds() <= 86400 else 7
            when = "时间待核" if due is None else due.strftime("%m-%d %H:%M %z")
            add(rank, "overdue" if rank == 1 else "pending", t["case"], "这件事现在谁在跟？",
                f"核对待办　{t['text']}（{when}）", [t["ref"]])
    for p in state["payments"].values():
        if p["unmatched_cents"]:
            add(2, "unassigned", None, "流水里写了单号吗？", "保留未认领款，不催款不冲账。", [p["ref"]])
    groups = {}
    for c in state["active_clues"].values():
        groups.setdefault((c["case"], c["topic"]), []).append(c)
    for (case, topic), group in groups.items():
        refs = [c["ref"] for c in group]
        if any(c["level"] == "disputed" for c in group):
            add(1, "disputed", case, "双方最后共同确认的是什么？", "争议单独保留，不用后来的口述覆盖原承诺。", refs)
        elif topic != "general" and len({c["text"] for c in group}) > 1:
            add(2, "compare_sources", case, "这些说法讲的是同一批、同一天的事吗？",
                "逐条对照，先别合并。多条记录不一定冲突。", refs)
        elif any(c["level"] != "checked" for c in group):
            for c in group:
                if c["level"] != "checked":
                    hint = lead(c["text"])
                    rank = (0 if "external_result" in hint["possible_topics"] else
                            1 if "commitment" in hint["possible_topics"] else 4 if hint["possible_topics"] else 6)
                    add(rank, "unverified", case, hint["one_question"],
                        hint["do_now"], [c["ref"]])
    for c in state["cases"].values():
        if c.get("dispatch_check") and c["dispatch_needs_refresh"]:
            add(1, "refresh", c["id"], "上次盘点以后又发过货或锁过货吗？",
                "旧排期先停，按新记录重新核对车和库。", [c["dispatch_check"]["ref"]])
        elif c.get("dispatch_check") and c["dispatch_check"]["status"] in ("in_transit","unknown"):
            add(0, "in_transit", c["id"], "最后一次交给司机，有接货记录吗？",
                "去向未核清，先查原来那辆车，不追加发货。", [c["dispatch_check"]["ref"]])
        elif c["not_yet_evidenced"] and c.get("dispatch_check",{}).get("status") != "pending":
            add(5, "missing_proof", c["id"], "还有别的签收或完成记录吗？", "先核实去向，不自动补发。", [c["ref"]])
    items.sort(key=lambda item: item["priority"])
    return {"as_of": state["as_of"], "scope": state["scope"], "revision": state["revision"],
            "ask_first": items[0]["ask"] if items else "有什么新情况还没记下来？",
            "next": items[0]["safe_step"] if items else "当前范围未检出待核项，不能据此认定全部结清。",
            "queue": items, "authorization": False}


def owner_note(snapshot, at=None):
    """A short paper fallback with no account, software or file instructions."""
    state = check(snapshot)
    agenda = desk(snapshot, at)
    point = instant(state["as_of"])
    rows = [f"手边便条　记到 {point:%Y-%m-%d %H:%M %z}", state["scope"]]
    targets = {**state["cases"],**state["matters"]}
    first = agenda["queue"][0] if agenda["queue"] else {}
    focus = first.get("case")
    order = sorted(targets, key=lambda key: key != focus)
    for key in order[:3]:
        c = targets[key]
        if key in state["cases"]:
            d = c.get("dispatch_check")
            extra = ""
            if d and (c["dispatch_needs_refresh"] or d["status"] in ("unknown","in_transit")):
                extra = " 先查原车和回执，不要补发。"
            elif d and d["status"] == "pending":
                extra = f" 现场另核到还有 {d['pending_qty']}{c['unit']} 未发。"
            elif c["not_yet_evidenced"]:
                extra = " 先查去向，不要补发。"
            rows.append(f"· {c['label']}　约定 {c['qty']}{c['unit']}，签收凭据 {c['signed']}{c['unit']}，"
                        f"未见签收 {c['not_yet_evidenced']}{c['unit']}。"+extra)
        else:
            clues = [e["text"] for e in state["active_clues"].values() if e["case"] == key]
            detail = " 手边说法「"+clues[-1]+"」" if clues else ""
            rows.append("· "+c["label"]+"　范围待核。"+detail)
    if len(order)>3:
        rows.append(f"还有 {len(order)-3} 件未列。请保留完整记录。")
    open_payments = [p["unmatched_cents"] for p in state["payments"].values() if p["unmatched_cents"]]
    if open_payments:
        n = sum(open_payments)
        rows.append(f"· 有 {len(open_payments)} 笔收款尚未分完，共 {n//100:,}.{n%100:02d} 元待核。不要自行冲账或催款。")
    tasks = list(state["tasks"].values())
    uncertain = [t for t in tasks if t["state"]=="uncertain"]
    if uncertain:
        rows.append(f"先别重做　有 {len(uncertain)} 个动作没查到结果。"+uncertain[0]["last"]["text"])
    active = [t for t in tasks if t["state"]=="draft"]
    if active:
        t = min(active,key=lambda t:(t["due"]=="unknown",instant(t["due"]) if t["due"]!="unknown" else point))
        when = instant(t["due"]).strftime("%m-%d %H:%M %z") if t["due"]!="unknown" else "时间待核"
        rows.append(f"待跟进　{t['owner']}，{when}。{t['text']}")
    if state["holds"]:
        rows.append("仍在暂停　"+next(iter(state["holds"].values()))["text"])
    rows.append("现在先做　"+agenda["next"])
    rows.append("只问一句　"+agenda["ask_first"])
    rows.append("这张纸只提最急的事，不代替原单，也不代表已经对外办过。")
    return "\n".join(rows)
