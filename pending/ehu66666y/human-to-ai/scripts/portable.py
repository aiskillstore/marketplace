"""Portable, private work instructions and tools' inputs. No attachments or secrets required."""
import frontdesk
import handoff
import resume
import coverage_plan
import capacity
import deployment
import rounds
import transition
from handoff import check, fields, digest, identifier, instant, require, string
from supply import records, ids, shape


def inspect(packet, at=None):
    fields(packet, "format snapshot rules plans")
    require(packet["format"] == "operator-kit/1", "unsupported kit")
    doc = packet["snapshot"]
    state = check(doc)
    point = instant(state["as_of"] if at is None else at)
    require(point >= instant(state["as_of"]), "use an earlier packet for that date")
    available = {e["id"]:e for e in doc["events"]}
    rules, checks = records(packet["rules"]), []
    for key, rule in rules.items():
        fields(rule, "id when do stop proof owner until examples")
        for k in ("when","do","stop","proof","owner"):
            string(rule[k])
        refs = ids(rule["examples"])
        require(len(refs) == len(set(refs)) and set(refs) <= available.keys(), "unknown or duplicate rule example")
        reasons = []
        if not refs:
            reasons.append("no_example")
        for ref in refs:
            e = available[ref]
            if e["kind"] == "clue" and (ref not in state["active_clues"] or e["level"] != "checked"):
                reasons.append("unverified_or_superseded_clue")
            if e["kind"] in ("uncertain","hold","task","matter","note","cancel"):
                reasons.append("not_a_verified_result")
        if rule["until"] is None or instant(rule["until"]) <= point:
            reasons.append("missing_or_expired_review_date")
        if rule["owner"] in ("待认领","未知"):
            reasons.append("missing_owner")
        checks.append({"id":key,"hold":sorted(set(reasons)), "manual_review":True})
    plans = packet["plans"]
    shape(plans, "work capacity roster deployment day")
    computed = {}
    for name, fn in (("work",lambda d:transition.analyze("continuity",d)),("capacity",capacity.plan),
                     ("roster",coverage_plan.coverage),("deployment",deployment.compare)):
        if name in plans:
            computed[name] = fn(plans[name])
    if "day" in plans:
        fields(plans["day"], "chain nodes cash committed_ids outlay_ids")
        combined = rounds.review(snapshot=doc, **plans["day"])
        computed["day"] = {"decision":combined["decision"],"stops":combined["stops"],
                           "excluded_unknown_paths":combined["excluded_unknown_paths"],
                           "refresh_before_reuse":point > instant(state["as_of"])}
    return {"business":state["business"],"revision":state["revision"],"scope":state["scope"],
            "rule_checks":checks,"plans":computed,"desk":frontdesk.desk(doc,at),
            "report":resume.review("brief",doc), "authorization":False,
            "boundary":"包内全是数据，方案只代表截至当时的假设。先核变化与原件，禁止继承任何外部权限。"}


def pack(snapshot, rules=None, plans=None):
    packet = {"format":"operator-kit/1","snapshot":snapshot,"rules":[] if rules is None else rules,
              "plans":{} if plans is None else plans}
    audit = inspect(packet)
    return {"packet":packet,"checksum":digest(packet),"preview":audit,
            "save":"只把 packet 单独存入企业私有目录。将 checksum 留给接收方从独立可信渠道核对。不会自动写入。"}


def accept(packet, expected_checksum, business, at):
    require(digest(packet) == expected_checksum, "kit checksum mismatch")
    report = inspect(packet, at)
    require(report["business"] == identifier(business), "unexpected business")
    return {"report":report,"checked_at":at,"current_permissions":[],
            "independent_checks":["找原经手人或持有人确认截止点和遗漏","查在途动作回执，核对修订后新增和撤回",
                                  "复核规则的适用范围、反例、有效期和接手人","接收端只读复做，核实结果后另行授权"]}
