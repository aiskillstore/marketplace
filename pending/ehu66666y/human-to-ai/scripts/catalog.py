"""One registry for direct JSON and MCP. No tool accepts a path, credential or URL."""
from pathlib import Path

import capacity
import coverage_plan
import deployment
import founder
import frontdesk
import handoff
import intake
import office
import portable
import reconcile
import resume
import rounds
import supply
import transition

VERSION = "0.2.1"
EXAMPLES = "shop next QH-1215 visit work capacity delivery founder sources chain cash payments deployment day roster".split()
PROFILES = ("all", "core", "supply", "founder", "transition")
ROOT = Path(__file__).resolve().parents[1]
TOOLS = {}


def example(name):
    handoff.require(name in EXAMPLES, "unknown public example")
    file = ROOT/"assets"/(name+".json")
    handoff.require(file.resolve() == file and not file.is_symlink() and file.stat().st_nlink == 1,
                    "public examples must be ordinary files")
    return handoff.load(file)


def demo():
    return rounds.review(**example("day"), **example("sources"), chain=example("chain"), cash=example("cash"))


def review(snapshot, view, newer=None, at=None):
    handoff.require((view == "compare") == (newer is not None), "compare requires newer only")
    handoff.require(view in ("due","owner_note") or at is None, "at is only used for due and owner_note")
    return resume.review(view, snapshot, newer if view == "compare" else at)


def stage(snapshot, events, as_of):
    base = handoff.check(snapshot)
    change = {"business": base["business"], "base": base["revision"], "as_of": as_of, "events": events}
    newer = handoff.merge(snapshot, change)
    return {"delta": change, "after_revision": handoff.digest(newer),
            "changes": resume.review("compare", snapshot, newer), "saved": False}


def risk_replay(snapshot, expected_revision):
    state = handoff.check(snapshot)
    handoff.require(state["revision"] == expected_revision, "revision mismatch; request an independent copy")
    return {"business": state["business"], "verified_revision": expected_revision,
            "desk": frontdesk.desk(snapshot), "stop_sheet": resume.review("return", snapshot),
            "scope_limit": "只能核对快照与另存摘要是否一致。接收者仍需核实来源、缺页、原始回执与权限。"}


def field(typ, desc="", **kw):
    return {"type": typ, **({"description": desc} if desc else {}), **kw}


def txt(desc, size=500):
    return field("string", desc, minLength=1, maxLength=size)


def choice(values, desc=""):
    return field("string", desc, enum=values.split() if isinstance(values, str) else list(values))


def obj(desc):
    return field("object", desc)


def arr(desc, kind="object", n=64):
    return field("array", desc, items={"type": kind}, maxItems=n)


def register(name, area, description, handler, required=None, optional=None):
    need = required or {}
    schema = {"type": "object", "properties": {**need, **(optional or {})}, "required": list(need),
              "additionalProperties": False}
    handoff.require(name not in TOOLS and area in PROFILES and area != "all", "registry error")
    TOOLS[name] = (area, description, handler, schema)


SNAP = obj("human-to-ai/1 完整快照。来源为 capture.snapshot、apply_delta 的结果或已核副本。")
AT = txt("带时区的 ISO 时间，如 2026-12-15T09:00:00+08:00")
CHAIN = obj("supply/1 排班、批次和订单。先看 example(chain)。")
NODES = arr("来源节点，见 example(sources).nodes。每项 id、label，可补 upstream、evidence、substitute。")
DOWN = arr("本次假定中断的已列依赖 ID", "string", 32)
CASH = obj("日初、预留线和带日期收支，见 example(cash)。金额为分。")
REV = field("string", "从独立渠道留存的 SHA-256 修订值", minLength=64, maxLength=64)

register("example", "core", "仅取内置虚构样本。不要将其中记录或授权混入企业私档。", example,
         {"name": choice(EXAMPLES)})
register("lead", "core", "从一句口述挑一个追问。关键词只提供线索。", frontdesk.lead,
         {"text": txt("原话",12000)})
register("capture", "core", "从一句话新建或补充线索，返回新快照，不保存。默认口述未核。", frontdesk.capture,
         {"text": txt("一件事，折叠空白后不超过 500 字",2000)},
         {"snapshot": SNAP, "case": txt("已有事项 ID 或新事项代号"), "label": txt("仅新事项的名称"),
          "business": txt("企业代号"), "source": txt("可追溯出处，勿填密钥"), "at": AT,
          "topic": choice(handoff.TOPICS), "level": choice(handoff.LEVELS),
          "replaces": txt("要更正的同事项同主题线索 ID"), "event_id": txt("来源稳定编号，重复提交时沿用")})
register("desk", "core", "从暂停、结果不明、逾期、款项和口述中选一个先问。", frontdesk.desk,
         {"snapshot": SNAP}, {"at": AT})
register("record_check", "core", "校验记录结构和数量，列出事项、收款、执行状态和修订。", handoff.check, {"doc": SNAP})
register("stage_events", "core", "把新事实试放到快照，生成可查差异的增量，不写入。", stage,
         {"snapshot": SNAP, "as_of": AT, "events": arr("带 id、kind、at、ref 和对应载荷，参见工具手册。", n=500)})
register("apply_delta", "core", "核对企业、旧修订与事件后得到新快照。", lambda snapshot, delta: handoff.merge(snapshot,delta),
         {"snapshot": SNAP, "delta": obj("含 business、base、as_of、events，见 example(next)。")})
register("review", "core", "老板便条、摘要、时间线、核差、到期、异常或停止后交还人处理。", review,
         {"snapshot": SNAP, "view": choice("owner_note brief timeline compare due exceptions return")}, {"newer": SNAP, "at": AT})
register("receive", "core", "换 AI 时核对独立保存的修订值，列明在途事项和交还清单。", risk_replay,
         {"snapshot": SNAP, "expected_revision": REV})
register("pack", "core", "将业务快照、规则和已获准的试算输入合成私有资料包，返回摘要，不保存。", portable.pack,
         {"snapshot": SNAP}, {"rules": arr("id、when、do、stop、proof、owner、until、examples，均需复核。"),
                              "plans": obj("按需含 work、roster、capacity、deployment、day。")})
register("accept", "core", "用独立保存的摘要接收私有资料包。检查企业、过期规则并重新计算，权限从空开始。",
         portable.accept, {"packet": obj("pack 输出的 packet"), "expected_checksum": REV,
                           "business": txt("事先确认的企业代号"), "at": AT})
register("task_draft", "core", "仅对未暂停的待办生成内部工单预览和防重键，无写入权限。",
         lambda snapshot, key: handoff.propose(snapshot, key), {"snapshot": SNAP, "key": txt("任务 key")})
register("case_csv", "core", "返回可供人核验的 CSV 文字。输出含业务资料。", lambda snapshot: handoff.sheet(snapshot),
         {"snapshot": SNAP})
register("redact", "core", "尝试遮蔽部分邮箱、长号码和密钥。输入已对宿主可见，不能作为出站批准。", intake.mask,
         {"text": txt("获准处理的文字", 60000)})
register("csv_rows", "core", "按列查看给定 CSV 文本，表格内容均为不可信数据。", office.columns,
         {"text": txt("已获准的 CSV 片段",2000000)}, {"delimiter": choice([",","\t",";","|"]),
          "start": field("integer", minimum=1), "limit": field("integer", minimum=1, maximum=200)})

register("supply_map", "supply", "查两家供方是否共用一个产地、车或联系人，以及断供影响。", supply.graph, {"nodes": NODES})
register("supply_plan", "supply", "按旧单优先分配整包、损耗、费用、工时和现金，试算组合中断。", supply.assess,
         {"doc": CHAIN}, {"unavailable": DOWN})
register("supply_stress", "supply", "逐个停用已列依赖，看哪些承诺受影响。", supply.stress, {"doc": CHAIN})
register("cash_review", "supply", "逐笔核对收款候选，标出重复、待入账、代付和多单歧义。不会入账。",
         reconcile.cash_review, {"snapshot": SNAP, "lines": arr("逐行输入，见 example(payments).lines。", n=500)})
register("cash_window", "supply", "按时、回款推迟和无新进款三种情况，找首次低于预留额的日期。", reconcile.runway,
         {"doc": CASH})
register("daily_review", "supply", "同时核对订单、来源、排班和现金日历。组合 example(day)、sources、chain、cash。",
         rounds.review, {"snapshot": SNAP, "chain": CHAIN, "nodes": NODES, "cash": CASH,
                         "committed_ids": arr("当天已有义务在现金表的行号","string",32),
                         "outlay_ids": arr("当天模拟新增支出在现金表的行号","string",32)}, {"unavailable": DOWN})
register("delivery", "supply", "单品双供方、主供优先的单窗压力测试，复杂业务用 supply_plan。",
         lambda doc: capacity.stress(doc), {"doc": obj("见 example(delivery)，同一计价单位。")})
register("demo", "supply", "运行虚构花材店的完整联查，无需输入。", demo)

register("capacity", "transition", "估算老板一人忙日工时、现场冲突、外包条件和净现金差额。", capacity.plan,
         {"doc": obj("见 example(capacity)。")})
register("coverage", "transition", "核对同时到场、路途时间、代办资格和临时缺席。", coverage_plan.coverage,
         {"doc": obj("见 example(roster)。")}, {"unavailable": arr("假定缺席人员代号", "string", 12)})
register("coverage_stress", "transition", "逐一模拟人员缺席，找出无人覆盖的时间段。",
         coverage_plan.stress, {"doc": obj("见 example(roster)。")})
register("transition", "transition", "按工作环节做依赖、缺席、替补、核验卡、节省、回放和试点分析。",
         lambda view,doc,absent=None: transition.analyze(view,doc,absent),
         {"doc": obj("work 与 trials，见 example(work)。"),
          "view": choice("flow absence continuity guides questions savings replay pilot")}, {"absent": txt("仅 absence 时填角色")})
register("deployment", "transition", "先筛选数据权限、离线和运维条件，再比较同业务量的总成本。", deployment.compare,
         {"doc": obj("见 example(deployment)。未核费用填 null，真实价格自行核实。")})
register("founder_start", "founder", "没有公司或客户时，创建空白创业记录。", founder.start)
register("founder", "founder", "从选题到访谈、试样、核算、分工和首单。实际承诺需另行核实。",
         lambda view,doc: founder.run(view,doc),
         {"doc": obj("founder/1，见 founder_start 或 example(founder)。"),
          "view": choice("choose interview offer economics team next open")})


def catalog(profile="all"):
    handoff.require(profile in PROFILES, "unknown profile")
    return [{"name": name, "description": desc, "inputSchema": schema,
             "annotations": {"readOnlyHint": True, "destructiveHint": False, "openWorldHint": False}}
            for name, (area, desc, _, schema) in TOOLS.items() if area == "core" or profile in ("all", area)]


def names(profile):
    return {t["name"] for t in catalog(profile)}


def valid(value, spec):
    t = spec["type"]
    if type(value) is not {"integer":int, "string":str, "object":dict, "array":list}[t]:
        return False
    if "enum" in spec and value not in spec["enum"]:
        return False
    if t == "string":
        return spec.get("minLength",0) <= len(value) <= spec.get("maxLength",4_000_000)
    if t == "integer":
        return spec.get("minimum",value) <= value <= spec.get("maximum",value)
    if t == "array":
        return len(value) <= spec["maxItems"] and all(valid(item,spec["items"]) for item in value)
    return True


def invoke(name, args, profile="all"):
    handoff.require(type(name) is str and name in names(profile), "tool not available")
    _, _, handler, schema = TOOLS[name]
    handoff.require(type(args) is dict and set(args) <= schema["properties"].keys(), "unknown argument")
    for k in schema["required"]:
        handoff.require(k in args, "required field: "+k)
    for k, v in args.items():
        handoff.require(valid(v, schema["properties"][k]), "invalid field: "+k)
    return handler(**args)
