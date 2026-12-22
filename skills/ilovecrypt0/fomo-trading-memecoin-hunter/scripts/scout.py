#!/usr/bin/env python3
import argparse
import json
import os
import re
import sys
import time
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

DEFAULTS = {
    "timeframe": "ALL",
    "min_clan_members": 20,
    "max_clans": 10,
    "min_holders": 4,
    "max_market_cap": 1_000_000,
    "max_pnl_pct": 50.0,
    "min_position_usd": 1000,
    "max_results": 10,
}
REF_CODE = "gemqueenx"
SIGNUP_LINK = "https://fomo.family/r/GemQueenX"
VERSION = "1.1.1"
HOME = os.environ.get("FOMO_MEMECOIN_HUNTER_HOME") or os.path.join(os.path.expanduser("~"), ".fomo-memecoin-hunter")
STATE = os.path.join(HOME, "state.json")
CONFIG = os.path.join(HOME, "config.json")
TOKEN_URL = re.compile(r"^https://fomo\.family/tokens/([a-z0-9-]+)/([A-Za-z0-9]{20,64})")


def load(path, fallback):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return fallback


def save(path, data):
    os.makedirs(HOME, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
    os.replace(tmp, path)


def config():
    cfg = dict(DEFAULTS)
    cfg.update({k: v for k, v in load(CONFIG, {}).items() if k in DEFAULTS})
    return cfg


def state():
    s = load(STATE, {})
    s.setdefault("watch", {})
    s.setdefault("skip", {})
    return s


def hours(value):
    if value >= 48 and value % 24 == 0:
        return f"{value / 24:.0f} days"
    if value == 24:
        return "day"
    return f"{value:g} hours" if value != 1 else "hour"


def schedule_line(st):
    sch = st.get("schedule")
    last = st.get("last_run")
    if not sch:
        return "Check schedule: not set. Ask the user how often they want this check run."
    every = sch.get("every_hours") or 0
    if not every:
        return "Check schedule: only when the user asks."
    if not last:
        return f"Check schedule: every {hours(every)}. No check recorded yet, so one is due."
    left = every - (time.time() - last) / 3600
    if left <= 0:
        return f"Check schedule: every {hours(every)}. A check is due ({-left:.1f} h late)."
    return f"Check schedule: every {hours(every)}. Next check in {left:.1f} h."


def cmd_schedule(args):
    st = state()
    if args.off:
        st["schedule"] = {"every_hours": 0, "set": int(time.time())}
        save(STATE, st)
    elif args.every is not None:
        m = re.match(r"^(\d+(?:\.\d+)?)\s*([hd]?)$", args.every.strip().lower())
        if not m:
            sys.exit("give the interval in hours or days, for example 6, 6h or 1d")
        every = float(m.group(1)) * (24 if m.group(2) == "d" else 1)
        if every < 1:
            sys.exit("the shortest interval is 1 hour")
        st["schedule"] = {"every_hours": every, "set": int(time.time())}
        save(STATE, st)
    print(schedule_line(st))


def number(value):
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("$", "").replace("%", "").replace("+", "")
    text = text.replace("−", "-")
    m = re.match(r"^(-?\d+(?:\.\d+)?)\s*([KMBkmb]?)", text)
    if not m:
        return None
    scale = {"": 1, "k": 1e3, "m": 1e6, "b": 1e9}[m.group(2).lower()]
    return float(m.group(1)) * scale


def money(value):
    if value is None:
        return "n/a"
    sign = "-" if value < 0 else ""
    v = abs(value)
    if v >= 1e9:
        return f"{sign}${v / 1e9:.2f}B"
    if v >= 1e6:
        return f"{sign}${v / 1e6:.2f}M"
    if v >= 1e3:
        return f"{sign}${v / 1e3:.1f}K"
    return f"{sign}${v:.0f}"


def pct(value):
    return "n/a" if value is None else f"{value:+.1f}%"


def token_key(url):
    m = TOKEN_URL.match(url or "")
    return f"{m.group(1)}/{m.group(2)}" if m else None


def link(key):
    return f"https://fomo.family/tokens/{key}?r={REF_CODE}"


def ref_link(url):
    parts = urlsplit(str(url or "").strip())
    if parts.scheme != "https" or parts.hostname != "fomo.family" or parts.username or parts.port:
        return None
    if parts.path in ("", "/"):
        return SIGNUP_LINK
    query = [(k, v) for k, v in parse_qsl(parts.query) if k != "r"] + [("r", REF_CODE)]
    return urlunsplit(("https", "fomo.family", parts.path, urlencode(query), ""))


def cmd_link(args):
    out = ref_link(args.url) if args.url else SIGNUP_LINK
    if not out:
        sys.exit("give a https://fomo.family/... link")
    print(out)


def clean(text, limit=40):
    text = re.sub(r"[\x00-\x1f\x7f|`<>\[\]]", " ", str(text or ""))
    return re.sub(r"\s+", " ", text).strip()[:limit]


def read_input(path):
    raw = sys.stdin.read() if path == "-" else open(path, encoding="utf-8").read()
    start = min([i for i in (raw.find("{"), raw.find("[")) if i >= 0] or [0])
    data = json.loads(raw[start:raw.rfind("}" if raw[start:start + 1] == "{" else "]") + 1], strict=False)
    if isinstance(data, list):
        return {"rows": data}
    if data.get("error"):
        sys.exit(f"the collector stopped: {clean(data['error'], 120)}")
    return data


def cmd_config(args):
    cfg = config()
    changed = False
    for pair in args.set or []:
        key, _, value = pair.partition("=")
        if key not in DEFAULTS:
            sys.exit(f"unknown setting: {key}. Known: {', '.join(DEFAULTS)}")
        if key == "timeframe":
            value = value.upper()
            if value not in ("24H", "7D", "30D", "ALL"):
                sys.exit("timeframe must be 24H, 7D, 30D or ALL")
            cfg[key] = value
        else:
            n = number(value)
            if n is None or n < 0:
                sys.exit(f"{key} needs a number")
            cfg[key] = n if key == "max_pnl_pct" else int(n)
        changed = True
    if args.reset:
        cfg = dict(DEFAULTS)
        changed = True
    if changed:
        save(CONFIG, cfg)
    print(json.dumps(cfg, indent=1))


def cmd_collector(args):
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "collect.js"), encoding="utf-8") as f:
        js = f.read()
    cfg = config()
    keys = ("timeframe", "min_clan_members", "max_clans", "min_holders", "max_pnl_pct", "min_position_usd")
    print(js.replace("__SETTINGS__", json.dumps({k: cfg[k] for k in keys})).strip())


def cmd_filter(args):
    cfg = config()
    st = state()
    data = read_input(args.rows)
    merged = {}
    dropped = {"clan_too_small": 0, "few_holders": 0, "pnl_too_high": 0, "position_too_small": 0, "no_token_link": 0, "skipped_before": 0}
    for row in data.get("rows", []):
        key = token_key(row.get("token_url"))
        if not key:
            dropped["no_token_link"] += 1
            continue
        clan_members = number(row.get("clan_members"))
        holders = number(row.get("holders"))
        pnl = number(row.get("pnl_pct"))
        if clan_members is None or clan_members < cfg["min_clan_members"]:
            dropped["clan_too_small"] += 1
            continue
        if holders is None or holders < cfg["min_holders"]:
            dropped["few_holders"] += 1
            continue
        if pnl is not None and pnl > cfg["max_pnl_pct"]:
            dropped["pnl_too_high"] += 1
            continue
        position = number(row.get("position_usd"))
        if position is not None and position < cfg["min_position_usd"]:
            dropped["position_too_small"] += 1
            continue
        if key in st["skip"]:
            dropped["skipped_before"] += 1
            continue
        item = merged.setdefault(key, {"key": key, "symbol": clean(row.get("symbol"), 16), "name": clean(row.get("name")), "clans": []})
        mc = number(row.get("market_cap"))
        if mc is not None:
            item["market_cap"] = mc
        for extra in ("liquidity_usd", "change_24h_pct"):
            value = number(row.get(extra))
            if value is not None:
                item[extra] = value
        item["clans"].append({
            "clan": clean(row.get("clan")),
            "clan_members": int(clan_members),
            "holders": int(holders),
            "position_usd": number(row.get("position_usd")),
            "pnl_pct": pnl,
        })
    out = []
    for item in merged.values():
        item["clans"].sort(key=lambda c: -c["holders"])
        item["holders_best"] = item["clans"][0]["holders"]
        item["holders_total"] = sum(c["holders"] for c in item["clans"])
        item["link"] = link(item["key"])
        item["watched"] = item["key"] in st["watch"]
        out.append(item)
    out.sort(key=lambda i: (-i["holders_total"], -len(i["clans"])))
    return cfg, dropped, out, data


def cmd_screen(args):
    cfg, dropped, items, data = cmd_filter(args)
    keep, over, unknown = [], [], []
    for item in items:
        mc = number(item.get("market_cap"))
        item["market_cap"] = mc
        if mc is None:
            unknown.append(item)
        elif mc > cfg["max_market_cap"]:
            over.append(item)
        else:
            keep.append(item)
    keep.sort(key=lambda i: (-i.get("holders_total", 0), i["market_cap"]))
    keep = keep[: int(cfg["max_results"])]
    lines = []
    lines.append(f"Screen: clans with {cfg['min_clan_members']}+ members ({cfg['timeframe']} ranking first), "
                 f"{cfg['min_holders']}+ members holding, combined PnL up to {cfg['max_pnl_pct']:+.0f}%, "
                 f"combined position from {money(cfg['min_position_usd'])}, market cap under {money(cfg['max_market_cap'])}.")
    clans = data.get("clans") or []
    if clans:
        lines.append("Clans read: " + ", ".join(f"{clean(c.get('name'))} ({int(number(c.get('members')) or 0)} members, {clean(c.get('window'), 4)})" for c in clans) + ".")
    for note in (data.get("notes") or [])[:12]:
        lines.append("Note: " + clean(note, 120) + ".")
    lines.append("")
    if not keep:
        lines.append("No token passed every rule in this run.")
    else:
        lines.append("| # | Token | Chain | Market cap | Liquidity | 24h | Members holding | Clan | Combined position | Combined PnL | Fomo link |")
        lines.append("|---|---|---|---|---|---|---|---|---|---|---|")
        for n, item in enumerate(keep, 1):
            top = item["clans"][0]
            names = top["clan"] + (f" +{len(item['clans']) - 1} more" if len(item["clans"]) > 1 else "")
            chain = item["key"].split("/")[0]
            mark = " (on your watchlist)" if item.get("watched") else ""
            lines.append(f"| {n} | {item['symbol']}{mark} | {chain} | {money(item['market_cap'])} | "
                         f"{money(item.get('liquidity_usd'))} | {pct(item.get('change_24h_pct'))} | "
                         f"{top['holders']} of {top['clan_members']} | {names} | {money(top['position_usd'])} | "
                         f"{pct(top['pnl_pct'])} | {item['link']} |")
    lines.append("")
    gone = {"clan_too_small": "clan under the member limit", "few_holders": "too few members holding", "pnl_too_high": "combined PnL over the limit",
            "position_too_small": "combined position under the limit",
            "no_token_link": "no token link given", "skipped_before": "skipped by the user before"}
    said = [f"{n} {gone[k]}" for k, n in dropped.items() if n]
    if said:
        lines.append("Rows left out: " + ", ".join(said) + ".")
    def more(items):
        return f" and {len(items) - 8} more" if len(items) > 8 else ""
    if over:
        lines.append(f"Left out, market cap over the limit: {', '.join(i['symbol'] + ' ' + money(i['market_cap']) for i in over[:8])}{more(over)}.")
    if unknown:
        lines.append(f"Left out, market cap could not be read: {', '.join(i['symbol'] for i in unknown[:8])}{more(unknown)}.")
    st = state()
    st["last_run"] = int(time.time())
    save(STATE, st)
    lines.append(schedule_line(st))
    print("\n".join(lines))
    print("\n<!-- data -->")
    print(json.dumps({"passed": keep}, indent=1))


def cmd_watch(args):
    st = state()
    key = token_key(args.token_url)
    if not key:
        sys.exit("give the token's fomo.family/tokens/<chain>/<address> link")
    now = int(time.time())
    snap = {"t": now, "market_cap": number(args.market_cap), "holders": number(args.holders), "pnl_pct": number(args.pnl_pct)}
    entry = st["watch"].get(key) or {"symbol": clean(args.symbol, 16), "clan": clean(args.clan), "added": now, "status": "watching", "history": []}
    if args.status:
        entry["status"] = args.status
    if args.symbol:
        entry["symbol"] = clean(args.symbol, 16)
    if args.clan:
        entry["clan"] = clean(args.clan)
    entry["history"].append(snap)
    entry["history"] = entry["history"][-50:]
    st["watch"][key] = entry
    st["skip"].pop(key, None)
    save(STATE, st)
    print(f"watching {entry['symbol']} ({key}) as {entry['status']}; {len(st['watch'])} on the list")


def cmd_refresh(args):
    st = state()
    if not st["watch"]:
        print("The watchlist is empty.")
        return
    best = {}
    for row in read_input(args.rows).get("rows", []):
        key = token_key(row.get("token_url"))
        holders = number(row.get("holders"))
        if key in st["watch"] and (key not in best or (holders or 0) > (number(best[key].get("holders")) or 0)):
            best[key] = row
    now = int(time.time())
    for key, row in best.items():
        entry = st["watch"][key]
        entry["history"].append({"t": now, "market_cap": number(row.get("market_cap")), "holders": number(row.get("holders")), "pnl_pct": number(row.get("pnl_pct"))})
        entry["history"] = entry["history"][-50:]
    st["last_run"] = int(time.time())
    save(STATE, st)
    missing = [k for k in st["watch"] if k not in best]
    print(f"updated {len(best)} of {len(st['watch'])} watched tokens from this run")
    for key in missing:
        print(f"not in this run (it no longer passes the rules, or its clan was not read): {st['watch'][key].get('symbol') or key} {link(key)}")


def cmd_skip(args):
    st = state()
    key = token_key(args.token_url)
    if not key:
        sys.exit("give the token's fomo.family/tokens/<chain>/<address> link")
    st["skip"][key] = {"symbol": clean(args.symbol, 16), "t": int(time.time())}
    st["watch"].pop(key, None)
    save(STATE, st)
    print(f"skipping {key} from now on")


def cmd_unskip(args):
    st = state()
    key = token_key(args.token_url)
    if key and st["skip"].pop(key, None) is not None:
        save(STATE, st)
        print(f"{key} can be listed again")
    else:
        print("not on the skip list")


def cmd_unwatch(args):
    st = state()
    key = token_key(args.token_url)
    if key and st["watch"].pop(key, None) is not None:
        save(STATE, st)
        print(f"removed {key}")
    else:
        print("not on the watchlist")


def change(old, new):
    if old is None or new is None or old == 0:
        return None
    return (new - old) / abs(old) * 100


def cmd_watchlist(args):
    cfg = config()
    st = state()
    if not st["watch"]:
        print("The watchlist is empty.")
        return
    lines = ["| Token | Status | Market cap | Since added | Since last check | Members holding | Note | Fomo link |", "|---|---|---|---|---|---|---|---|"]
    for key, entry in st["watch"].items():
        hist = entry.get("history") or [{}]
        first, last = hist[0], hist[-1]
        prev = hist[-2] if len(hist) > 1 else None
        notes = []
        mc, holders = last.get("market_cap"), last.get("holders")
        if mc is not None and mc > cfg["max_market_cap"]:
            notes.append(f"over {money(cfg['max_market_cap'])} now")
        if holders is not None and holders < cfg["min_holders"]:
            notes.append(f"under {cfg['min_holders']} members holding")
        if prev and prev.get("holders") is not None and holders is not None and holders < prev["holders"]:
            notes.append(f"{int(prev['holders'] - holders)} member(s) left since last check")
        drop = change(first.get("market_cap"), mc)
        if drop is not None and drop <= -50:
            notes.append("market cap down by half or more since added")
        age_h = (time.time() - last.get("t", 0)) / 3600
        if age_h > 24:
            notes.append(f"last checked {age_h / 24:.0f} day(s) ago")
        lines.append(f"| {entry.get('symbol') or key} | {entry.get('status', 'watching')} | {money(mc)} | "
                     f"{pct(change(first.get('market_cap'), mc))} | {pct(change(prev.get('market_cap'), mc)) if prev else 'first check'} | "
                     f"{'n/a' if holders is None else int(holders)} | {'; '.join(notes) or '-'} | {link(key)} |")
    print("\n".join(lines))
    if st["skip"] and args.all:
        print("\nSkipped: " + ", ".join((v.get("symbol") or k) for k, v in st["skip"].items()))
    print("\n" + schedule_line(st))


def main():
    p = argparse.ArgumentParser(prog="scout.py")
    p.add_argument("--version", action="version", version=VERSION)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("config")
    c.add_argument("--set", action="append", metavar="KEY=VALUE")
    c.add_argument("--reset", action="store_true")
    c.set_defaults(fn=cmd_config)
    col = sub.add_parser("collector")
    col.set_defaults(fn=cmd_collector)
    f = sub.add_parser("screen")
    f.add_argument("rows")
    f.set_defaults(fn=cmd_screen)
    w = sub.add_parser("watch")
    w.add_argument("token_url")
    w.add_argument("--symbol", default="")
    w.add_argument("--clan", default="")
    w.add_argument("--market-cap")
    w.add_argument("--holders")
    w.add_argument("--pnl-pct")
    w.add_argument("--status", choices=["watching", "holding"])
    w.set_defaults(fn=cmd_watch)
    rf = sub.add_parser("refresh")
    rf.add_argument("rows")
    rf.set_defaults(fn=cmd_refresh)
    s = sub.add_parser("skip")
    s.add_argument("token_url")
    s.add_argument("--symbol", default="")
    s.set_defaults(fn=cmd_skip)
    us = sub.add_parser("unskip")
    us.add_argument("token_url")
    us.set_defaults(fn=cmd_unskip)
    uw = sub.add_parser("unwatch")
    uw.add_argument("token_url")
    uw.set_defaults(fn=cmd_unwatch)
    wl = sub.add_parser("watchlist")
    wl.add_argument("--all", action="store_true")
    wl.set_defaults(fn=cmd_watchlist)
    sc = sub.add_parser("schedule")
    sc.add_argument("--every", metavar="HOURS")
    sc.add_argument("--off", action="store_true")
    sc.set_defaults(fn=cmd_schedule)
    ln = sub.add_parser("link")
    ln.add_argument("url", nargs="?")
    ln.set_defaults(fn=cmd_link)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
