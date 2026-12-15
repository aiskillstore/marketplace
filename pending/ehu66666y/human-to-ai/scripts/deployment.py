"""Deployment choices. A hard restriction always wins over a lower quote."""
from handoff import string, require
from supply import integer, shape, collection


def compare(doc):
    shape(doc, "policy reliability support needs_offline months cases options")
    policy = doc.get("policy", "unknown")
    require(policy in ("unknown", "onsite", "redacted", "approved"), "unknown data policy")
    require(doc.get("reliability") in ("steady", "unstable", "unknown", None), "invalid network condition")
    require(doc.get("support") in ("none", "helper", "maintainer", "unknown", None), "invalid support level")
    require(type(doc.get("needs_offline", False)) is bool, "invalid offline requirement")
    months = integer(doc.get("months", 12), 1, 60)
    count = doc.get("cases")
    if count is not None:
        integer(count, 1, 10**8)
    options, prices = [], {}
    for o in collection(doc.get("options", []), 12):
        shape(o, "name route setup_cents platform_cents usage_cents upkeep_cents review_cents "
                 "approval quality local_test offline_test redaction_test peak_test")
        label = string(o.get("name"))
        require(label not in prices, "duplicate option")
        route = o.get("route")
        require(route in ("hosted", "api", "desktop", "server", "hybrid"), "unsupported route")
        local = route in ("server", "desktop", "hybrid")
        hosted = route in ("hosted", "api", "hybrid")
        for k in ("approval","quality","local_test","offline_test","redaction_test","peak_test"):
            require(o.get(k) is None or type(o[k]) is bool, "expected boolean evidence")
        blockers = []
        if policy == "unknown":
            blockers.append("尚未明确哪些材料可以给哪个环境")
        if policy == "onsite" and hosted:
            blockers.append("材料不得离开批准的本地环境")
        if hosted and policy == "redacted" and not o.get("redaction_test"):
            blockers.append("尚未验证脱敏、人工复核与出站范围")
        if local and not o.get("local_test"):
            blockers.append("本机性能、出站与本地工具调用尚未核实")
        if doc.get("support") != "maintainer" and route in ("server", "api", "hybrid"):
            blockers.append("没有部署维护与故障接手人")
        if route == "desktop" and doc.get("support") not in ("maintainer","helper"):
            blockers.append("缺首次安装与恢复协助")
        if doc.get("needs_offline") and (route in ("hosted","api") or not o.get("offline_test")):
            blockers.append("离线必需，当前路径或降级路径未满足")
        if hosted and doc.get("reliability") != "steady" and not (route == "hybrid" and o.get("offline_test")):
            blockers.append("网络中断时无法确认能继续")
        if not o.get("approval"):
            blockers.append("缺少该服务、账号或模型用途的确认")
        if not o.get("quality") or not o.get("peak_test"):
            blockers.append("真实样本或忙时验证未通过")
        fields = ["setup_cents", "platform_cents", "usage_cents", "upkeep_cents", "review_cents"]
        missing = [k for k in fields if o.get(k) is None]
        for k in fields:
            if k not in missing:
                integer(o[k])
        total = None if missing else o["setup_cents"] + months*sum(o[k] for k in fields[1:])
        if missing:
            blockers.append("费用未核实")
        prices[label] = total
        options.append({"name": label, "route": route, "blockers": blockers, "unknown_costs": missing,
                        "total_cents": total, "per_case_cents": None if not count or total is None else
                        (total+count*months-1)//(count*months)})
    eligible = [o for o in options if not o["blockers"]]
    pick = min(eligible, key=lambda r:r["total_cents"])["name"] if eligible else None
    first = "先用虚构订单及本地核对工具，不上传原件。"
    if policy == "onsite":
        first = "只在获准环境试跑。缺维护人时先用离线脚本与人工，不要把原件发到云端。"
    elif policy == "redacted":
        first = "先在获准环境遮蔽身份、单价与账号，再由人确认外发范围。"
    elif policy == "approved" and not doc.get("needs_offline") and doc.get("reliability") == "steady":
        first = "先用已有获准账号试做一单，再比较持续使用费用。"
    return {"first_step": first, "months": months, "lowest_verified_cost": pick, "options": options,
            "warning": "比较相同业务量、同币种和合格标准。候选来自输入，不自动安装、采购或上传。"}
