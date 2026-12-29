"""Read-only Kling resource pack observations. No purchase or inference requests."""
import json
import re
import time
from decimal import Decimal, InvalidOperation
from urllib import request, error, parse

import account
import jobs

DAY = 86_400_000
DELAY = "资源包余量统计有 12 小时延迟，仅供参考。未查询现金或测试余额。"


def now_ms():
    return time.time_ns() // 1_000_000


def fetch(region, key, start, end):
    """Share a per-config one-request/second guard between concurrent CLI runs."""
    root = account.config_dir()
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    stamp = root / ".trailer-costs-last"
    with jobs.state_lock(stamp):
        if stamp.exists():
            left = 1.1 - (time.time() - stamp.stat().st_mtime)
            if left > 0:
                time.sleep(min(1.1, left))
        params = parse.urlencode(dict(start_time=start, end_time=end))
        req = request.Request(account.HOSTS[region] + "/account/costs?" + params, headers={
            "Authorization": "Bearer " + key, "Content-Type": "application/json",
            "User-Agent": account.user_agent()})
        jobs.save(stamp, {})
        try:
            with request.build_opener(account.NoRedirect()).open(req, timeout=12) as response:
                obj = json.load(response)
        except error.HTTPError as exc:
            if exc.code in (401, 403):
                raise PermissionError("资源包查询未授权，请核对账号。") from None
            raise OSError("资源包查询暂不可用") from None
    data = obj.get("data") if isinstance(obj, dict) else None
    if (not isinstance(data, dict) or str(obj.get("code")) not in ("0", "200")
            or str(data.get("code", 0)) not in ("0", "200")):
        raise ValueError("未取得可核验的资源包列表")
    rows = data.get("resource_pack_subscribe_infos")
    if rows is None:
        return None  # Some accounts return only code and msg. Never infer a zero balance.
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise ValueError("资源包字段不完整")
    return rows


def number(value):
    try:
        n = Decimal(str(value))
        if n.is_finite() and 0 <= n <= 10**15:
            return n
    except InvalidOperation:
        pass
    return None


def matches(row, media, model):
    name = str(row.get("resource_pack_name") or "").lower()
    desc = str(row.get("resource_pack_applicable_models") or "").lower()
    image = bool(re.search(r"图片|图像|生图|image", name))
    video = bool(re.search(r"视频|video", name))
    if not (image or video):
        image = bool(re.search(r"图片|图像|生图|image", desc))
        video = bool(re.search(r"视频|video", desc))
        if not image and not video and re.search(r"4[.]5[- ]*preview|4[.]0[- ]*flash", desc):
            video = True
    if image == video or image != (media == "image"):
        return False
    tier = str(row.get("resource_pack_tier") or "").lower()
    if model is None:
        return tier == "flagship"
    if tier and tier != "flagship":
        return False
    # An explicit model list takes precedence over the package tier.
    if model=="kling-3.0-omni":
        return (media=="video" and not re.search(r"不支持|排除|不适用|except|exclude|not supported",desc)
                and bool(re.search(r"(?<![0-9])3[.]0[- ]*omni(?![a-z])",desc)))
    if model not in ("kling-4.0", "kling-4.5-preview"):
        return False
    version = r"4\.5" if model == "kling-4.5-preview" else r"4\.0"
    if re.search(r"不支持|排除|不适用|except|exclude|not supported|only for other", desc):
        return False
    if re.search(r"\d+\.\d+", desc):
        return bool(re.search(r"(?<![\d.])" + version + r"(?![\d.]|[- ]*flash)", desc))
    return tier == "flagship" and ("全部" in desc or "all models" in desc or
                                   (not desc and model == "kling-4.0"))


def inspect(rows, media, model, since, needed, now):
    result = dict(checked_ms=now, media=media, model=model, notice=DELAY,
                  reported_units=None, new_pack_units=None, new_active_packs=0,
                  status="unknown", generation_tasks=0)
    if rows is None:
        result["guidance"] = "未返回资源包明细，暂时无法核实余额。"
        return result
    amounts, fresh, seen = [], [], set()
    for row in rows:
        rid = row.get("resource_pack_id")
        if type(rid) not in (int, str) or not rid or rid in seen or not matches(row, media, model):
            continue
        try:
            start, end = int(row["effective_time"]), int(row["invalid_time"])
            bought = int(row["purchase_time"])
        except (TypeError, KeyError, ValueError, OverflowError):
            continue
        if row.get("status") != "online" or not start <= now < end or not 0 < bought <= now:
            continue
        seen.add(rid)
        remaining = number(row.get("remaining_quantity"))
        amounts.append(remaining)
        if since is not None and bought >= since:
            fresh.append(remaining)
    if amounts and None not in amounts:
        result["reported_units"] = str(sum(amounts))
    if not fresh:
        result["status"] = "no_new_pack" if since is not None else "checked"
        return result
    result["new_active_packs"] = len(fresh)
    # Never let a stale old pack alone cover the estimate after an explicit refusal.
    known = sum((x for x in fresh if x is not None), Decimal(0))
    if None not in fresh:
        result["new_pack_units"] = str(known)
    if known >= needed > 0:
        result["status"] = "pack_active"
    elif None not in fresh:
        result["status"] = "reported_low"
    else:
        result["status"] = "quantity_pending"
    return result
