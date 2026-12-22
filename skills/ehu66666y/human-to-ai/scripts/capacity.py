"""Compare owner capacity and cash separately. No model, account, or network."""


def stress(r):
    """Maximum feasible batch given one time window, two suppliers, and cash before collection."""
    numbers = ("demand days daily_minutes minutes_each helper_units helper_cost stock price "
               "backup backup_price dispatch cash deposit reserve quote").split()
    flags = ["linked", "helper_ready", "backup_ready", "split_ok"]
    if type(r) is not dict or set(r) != set(numbers + flags):
        raise ValueError("check delivery fields")
    if any(type(r[k]) is not int or not 0 <= r[k] <= 10**9 for k in numbers) or any(
            type(r[k]) is not bool for k in flags):
        raise ValueError("invalid amount, time or decision")
    if not all(r[k] for k in ["days", "minutes_each", "price", "backup_price", "demand"]):
        raise ValueError("positive demand, time and costs required")
    helper = r["helper_ready"]
    time_cap = r["days"] * (r["daily_minutes"] // r["minutes_each"]) + (r["helper_units"] if helper else 0)
    stock_cap = r["stock"] + (r["backup"] if r["backup_ready"] else 0)
    cost = r["dispatch"] + (r["helper_cost"] if helper else 0)
    spendable = max(0, r["cash"] + (r["deposit"] if r["linked"] else 0) - r["reserve"])
    budget = max(0, spendable - cost)
    primary = min(r["stock"], budget // r["price"])
    cash_cap = primary + ((budget - primary * r["price"]) // r["backup_price"] if r["backup_ready"] and primary == r["stock"] else 0)
    size = min(r["demand"], time_cap, stock_cap, cash_cap)
    spend = cost + min(size, r["stock"]) * r["price"] + max(0, size - r["stock"]) * r["backup_price"] if size else 0
    full = r["demand"]
    gap = max(0, cost + min(full, r["stock"]) * r["price"] + max(0, full - r["stock"]) * r["backup_price"] - spendable)
    gaps = {"time_units_short": max(0, full - time_cap), "stock_units_short": max(0, full - stock_cap),
            "cash_short_if_backup_price_holds": gap}
    return {"capacity_by_time": time_cap, "capacity_by_supply": stock_cap, "max_feasible": size,
            "available_after_reserve": spendable, "batch_outlay": spend,
            "batch_quote_minus_outlay": size * r["quote"] - spend if size else None,
            "gaps": gaps, "uncovered_units": full - size, "may_discuss_split": r["split_ok"] and 0 < size < full,
            "can_commit": False, "note": "假设先用主供、整件加工，交运与临时人手按批收费。未含后批、税费及固定开支。"}


def plan(doc):
    keys = {"name", "fixed", "orders", "review", "exceptions", "handling", "onsite",
            "external_ready", "conflicts", "cash_saved", "cash_added"}
    if type(doc) is not dict or set(doc) != {"available", "routes"} or not (
            type(doc["available"]) is int and 1 <= doc["available"] <= 1440
            and type(doc["routes"]) is list and doc["routes"]):
        raise ValueError("need available minutes and routes")
    out = {}
    for r in doc["routes"]:
        if type(r) is not dict or set(r) != keys or type(r["external_ready"]) is not bool:
            raise ValueError("incomplete route")
        name = r["name"]
        if type(name) is not str or not name.strip() or name in out or not name.isprintable():
            raise ValueError("missing or duplicate name")
        for k in keys - {"name", "external_ready"}:
            if k.startswith("cash_") and r[k] is None:
                continue
            if type(r[k]) is not int or not 0 <= r[k] <= 10**10:
                raise ValueError("invalid " + k)
        minutes = r["fixed"] + r["orders"] * r["review"] + r["exceptions"] * r["handling"] + r["onsite"]
        free = doc["available"] - minutes
        cash = None if None in (r["cash_saved"], r["cash_added"]) else r["cash_saved"] - r["cash_added"]
        reasons = []
        if free < 0:
            reasons.append("忙日时间不足")
        if not r["external_ready"]:
            reasons.append("现场或外部服务未落实")
        if r["conflicts"]:
            reasons.append("有同时到场或截止冲突")
        if cash is None:
            reasons.append("每月现金影响待核")
        elif cash < 0:
            reasons.append("每月现金支出增加")
        out[name] = {"busy_minutes": minutes, "free_minutes": free, "monthly_cash_change": cash,
                     "blockers": reasons, "decision": "先解决缺口" if reasons else "可安排有人兜底的演练"}
    return {"routes": out, "scope": "只比较输入情景，未验证质量、市场需求、一次性成本或实际省款。"}
