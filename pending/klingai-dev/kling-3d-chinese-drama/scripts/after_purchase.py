"""Foreground, task-scoped consent. No checkout, unattended daemon or automatic retry."""
import argparse
from decimal import Decimal
import hashlib
import hmac
import json
from pathlib import Path
import secrets
import sys

import account
import jobs
import once_gate
import packs

NAME = account.USER_AGENT.split("/")[0]
TRAILER = NAME == "kling-gta6-style-life-trailer"
if TRAILER:
    import funding
    import studio as app
    import pricing
else:
    import purchase
    if purchase.BOARD or purchase.CHAR:
        import kling as app
    else:
        import studio as app

CHOICES = ["购买后自动生成（推荐）", "仅购买资源包", "暂不生成"]
STOP = "自动生成已停止。请核对原单和报价，保留草稿并重新预览。"


def require(condition):
    if not condition:
        raise ValueError(STOP)


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def sign(key, data):
    return hmac.new(key.encode(), ("purchase-once-v1/" + digest(data)).encode(), hashlib.sha256).hexdigest()


def restore(marker, approval=None):
    if TRAILER:
        return funding.preview(marker, app.submit, approval)
    return purchase.card(marker, app.rebuild if purchase.BOARD else app.submit, approval)


def context(marker):
    if TRAILER:
        rec, args, key = funding.load(marker)
        dest = funding.pending(marker, rec)
        opts = vars(args)
        quote = pricing.estimate(args)
        media = "image" if args.action == "image" else "video"
        created = rec["created_ms"]
        current = json.loads(Path(str(dest)+".review.json").read_text(encoding="utf-8"))
        require(current.get("restored") and not current.get("used"))
    else:
        rec, key = purchase.read(marker)
        dest = purchase.target(rec)
        opts, quote, media, created = rec["options"], rec["quote"], rec["media"], rec["created"]
        current = rec.get("approval")
    require(current and quote and quote.get("basis") and packs.number(quote["estimated_credits"])
            and 0 <= packs.now_ms()-created and media in ("image","video"))
    # Remote assets may be replaced between consent and submission.
    require("://" not in json.dumps(opts) and not dest.is_symlink())
    if not TRAILER and purchase.BOARD:
        project = json.loads(Path(opts["project"]).read_text(encoding="utf-8-sig"))
        require("://" not in json.dumps(project))
    route = rec["route"]
    require(route.split("/")[-1] in ("kling-4.0","kling-4.5-preview","kling-3.0-omni"))
    native = "none"
    if TRAILER or purchase.NATIVE_REVIEW:
        review = Path(str(dest)+".review.json")
        require(not review.is_symlink())
        saved = json.loads(review.read_text(encoding="utf-8"))
        require(not saved.get("used") and saved["id"] == (current["id"] if TRAILER else current["native"]))
        native = digest(saved)
    stable = digest({k:v for k,v in rec.items() if k != "approval"})
    return key, dict(native=native, stable=stable, marker=str(marker), release=account.USER_AGENT, dest=str(dest.resolve()),
                     review=current["id"], record=digest(rec), quote=quote, route=route,
                     region=rec["region"], media=media, price_end=created+packs.DAY)


def pack_id(row, region):
    rid = row.get("resource_pack_id")
    require(type(rid) in (int,str) and str(rid).strip())
    return digest([region, str(rid)])


def rows_for(ctx, key):
    now = packs.now_ms()
    rows = packs.fetch(ctx["region"], key, now-30*packs.DAY, now)
    require(isinstance(rows, list))
    found = {pack_id(row, ctx["region"]): row for row in rows}
    require(len(found) == len(rows))
    return found


def eligible(ctx, rows):
    now = packs.now_ms()
    needed = Decimal(ctx["quote"]["estimated_credits"])
    fresh = []
    for rid, row in rows.items():
        if rid in ctx["baseline"] or row.get("resource_pack_tier") != "flagship":
            continue
        data = packs.inspect([row], ctx["media"], ctx["route"].split("/")[-1],
                             ctx["start"]+1, needed, now)
        if data["new_active_packs"]:
            require(data["status"] == "pack_active")
            fresh.append((rid, int(row["invalid_time"])))
    require(len(fresh) <= 1)
    return fresh[0] if fresh else None


def live(ctx):
    now = packs.now_ms()
    require(ctx["start"] <= now < ctx["end"])
    if "grant" not in ctx:
        require(now < ctx["price_end"])
    if "ready" in ctx:
        require(ctx["ready"] <= now < min(ctx["ready"]+60000, ctx["pack_end"]))


INTERVAL = 20_000
WINDOW = 600_000


def catalog():
    folder = account.config_dir()/(".pending-"+digest([account.USER_AGENT,str(Path.cwd())])[:24])
    require(not folder.is_symlink())
    return folder


def pointer(marker):
    return catalog()/(digest(str(marker))+".json")


def remember(ctx, key):
    dest = pointer(ctx["marker"])
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    require(not dest.is_symlink())
    ref = dict(marker=ctx["marker"], start=ctx["start"], end=ctx["end"], handle=ctx["handle"])
    jobs.save(dest,dict(ref,mac=sign(key,ref)))


def indexed(dest, key):
    require(not dest.is_symlink())
    ref = json.loads(dest.read_text(encoding="utf-8"))
    require(hmac.compare_digest(ref.pop("mac"), sign(key,ref)) and pointer(ref["marker"]) == dest)
    require(ref["start"] <= packs.now_ms() < ref["end"])
    return ref


def pending():
    # Only this user's signed pointers for this project and package. No network calls.
    key, _ = account.key_and_source()
    matches = []
    if key:
        for dest in catalog().glob("*.json"):
            try:
                ref = indexed(dest,key)
                marker = Path(ref["marker"])
                path = Path(str(marker)+".once.json")
                require(not marker.is_symlink() and not path.is_symlink())
                ctx = json.loads(path.read_text(encoding="utf-8"))
                require(hmac.compare_digest(ctx.pop("mac"),sign(key,ctx)))
                require(all(ctx[k] == v for k,v in ref.items()) and ctx["phase"] in ("armed","ready"))
                active, now = context(marker)
                require(active == key and all(ctx[k] == v for k,v in now.items()))
                matches.append(dict(state=str(marker), handle=ctx["handle"], expires_at_ms=ctx["end"],
                                    media=ctx["media"], model=ctx["route"].split("/")[-1],
                                    region=ctx["region"], quote=ctx["quote"], task=Path(ctx["dest"]).name))
            except (ValueError, OSError, KeyError, TypeError, AttributeError):
                continue
    return dict(status="pending", tasks=matches, generation_tasks=0)


def waiting(ctx):
    next_time = ctx["last"]+INTERVAL
    remaining = ctx["start"]+WINDOW
    return dict(status="waiting" if next_time <= remaining else "paused", generation_tasks=0,
                check_after_ms=next_time, poll_until_ms=remaining, expires_at_ms=ctx["end"],
                notice=packs.DELAY)


def run(args):
    if args.command == "pending":
        return pending()
    raw = Path(args.state)
    require(not raw.is_symlink() and raw.is_file() and raw.name.endswith(".json"))
    marker = raw.resolve()
    path = Path(str(marker)+".once.json")
    require(not path.is_symlink())
    def previous():
        if not path.exists():
            return {}
        stored = json.loads(path.read_text(encoding="utf-8"))
        require(stored.get("marker") == str(marker) and stored.get("release") == account.USER_AGENT
                and "phase" in stored and "mac" in stored)
        return stored

    if args.command == "cancel":
        with jobs.state_lock(path):
            if previous().get("phase") == "spent":
                raise ValueError("已进入提交阶段，不能撤回，请只查询原单。")
            path.unlink(missing_ok=True)
            pointer(marker).unlink(missing_ok=True)
        return dict(status="cancelled", generation_tasks=0)

    def store(ctx, key, phase):
        ctx["phase"] = phase
        jobs.save(path, dict(ctx, mac=sign(key, ctx)))

    def verify(key, phase):
        record = json.loads(path.read_text(encoding="utf-8"))
        mac = record.pop("mac")
        require(hmac.compare_digest(mac, sign(key,record)) and record["phase"] == phase
                and record["session"] == digest(args.session))
        live(record)
        return record

    require(len(args.session) >= 16)
    if args.command == "offer":
        with jobs.state_lock(path):
            require(previous().get("phase") != "spent")
            path.unlink(missing_ok=True)
            pointer(marker).unlink(missing_ok=True)
            view = restore(marker)
            if view.get("status") != "awaiting_confirmation":
                return view
            key, ctx = context(marker)
            require(view.pop("review_id") == ctx["review"] and view["planned_tasks"] == 1)
            now = packs.now_ms()
            ctx.update(session=digest(args.session), offer=secrets.token_hex(16), start=now, end=now+300000)
            store(ctx,key,"offered")
            for field in ("confirm_label","expires_at_unix","expires_at_ms","guidance","requires_new_approval"):
                view.pop(field,None)
            view.update(status="choose_purchase", options=CHOICES, offer_id=ctx["offer"],
                        account_ref=sign(key,["account",ctx["region"]])[:10], actual_model=ctx["route"].split("/")[-1], region=ctx["region"],
                        expires_at_ms=min(ctx["end"],ctx["price_end"]), quote=ctx["quote"], auto_submit=False,
                        guidance="选择购买后自动生成，即同意新资源包生效后按本次预览扣费生成一次。授权有效 24 小时。前 10 分钟每 20 秒查一次，关闭对话后暂停，下次在原项目继续任务时恢复。提交前可取消。")
            return view

    key, current = context(marker)
    if args.command == "recover":
        with jobs.state_lock(path):
            ref = indexed(pointer(marker),key)
            ctx = previous()
            require(hmac.compare_digest(ctx.pop("mac"),sign(key,ctx)))
            require(ctx["phase"] in ("armed","ready") and ref["handle"] == args.handle
                    and all(ctx[k] == v for k,v in ref.items()) and all(ctx[k] == v for k,v in current.items()))
            require(ctx["start"] <= packs.now_ms() < ctx["end"] and ctx["session"] != digest(args.session))
            # The previous session can no longer check or finish. Always recheck the pack.
            ctx.update(session=digest(args.session),grant=secrets.token_hex(16),on_demand=True)
            if ctx["phase"] == "ready":
                ctx["expected_pack"] = ctx["pack"]
                for item in ("pack","pack_end","ready"):
                    ctx.pop(item,None)
            store(ctx,key,"armed")
            return dict(waiting(ctx),status="recovered",grant=ctx["grant"],quote=ctx["quote"])
    phase = {"authorize":"offered", "check":"armed", "finish":"ready"}[args.command]
    with jobs.state_lock(path):
        ctx = verify(key,phase)
        require(all(ctx[k] == v for k,v in current.items()))
        if phase == "offered":
            require(ctx["offer"] == args.approve_once)
        else:
            require(ctx["grant"] == args.grant)
        if phase == "armed":
            if packs.now_ms() < ctx["last"]+INTERVAL:
                return dict(waiting(ctx),status="wait_interval")
            if packs.now_ms() > ctx["start"]+WINDOW and not ctx.pop("on_demand",False):
                return dict(waiting(ctx),status="paused")
            ctx.pop("on_demand",None)
            ctx["last"] = packs.now_ms()
        # Move out of the executable phase before any network access. Never retry on error.
        store(ctx,key,"checking")

    try:
        rows = rows_for(ctx,key)
    except (OSError,ValueError) as err:
        if phase != "armed" or isinstance(err,PermissionError):
            raise
        with jobs.state_lock(path):
            require(verify(key,"checking") == ctx)
            store(ctx,key,"armed")
        return dict(waiting(ctx),unavailable=True)
    with jobs.state_lock(path):
        require(verify(key,"checking") == ctx)
        require(context(marker) == (key,current))
        if phase == "offered":
            now = packs.now_ms()
            ctx.update(baseline=sorted(rows), start=now, last=now, end=now+packs.DAY, handle=secrets.token_hex(16), grant=secrets.token_hex(16))
            store(ctx,key,"armed")
            remember(ctx,key)
            return dict(waiting(ctx),status="armed", grant=ctx["grant"], guidance="已授权本次生成一次，24 小时内有效。请自行购买对应资源包，提交前可随时取消。")
        active = eligible(ctx,rows)
        if phase == "armed":
            if "expected_pack" in ctx:
                require(active and active[0] == ctx["expected_pack"])
            if not active:
                store(ctx,key,"armed")
                return waiting(ctx)
            require(not (account.config_dir()/(".purchase-once-"+active[0])).exists())
            ctx.update(pack=active[0],pack_end=active[1],ready=packs.now_ms())
            store(ctx,key,"ready")
            return dict(status="verify_price", checked_ms=ctx["ready"], generation_tasks=0, notice=packs.DELAY)
        require(active == (ctx["pack"],ctx["pack_end"]))
        require(ctx["ready"] <= args.checked_ms <= packs.now_ms()
                and packs.number(args.total) == Decimal(ctx["quote"]["estimated_credits"])
                and args.basis == ctx["quote"]["basis"])
        store(ctx,key,"submitting")

    def consume(dest, region, active_key, route):
        # Lock only the local decision. A concurrent cancellation during GETs wins.
        with jobs.state_lock(path):
            require(verify(key,"submitting") == ctx)
            require(str(dest.resolve()) == ctx["dest"] and active_key == key == account.key_and_source()[0]
                    and region == ctx["region"] == account.region() and route == ctx["route"])
            claim = account.config_dir()/(".purchase-once-"+ctx["pack"])
            claim.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
            jobs.save(claim,dict(consumed_ms=packs.now_ms()),create=True)
            store(ctx,key,"spent")
            pointer(marker).unlink(missing_ok=True)

    token = once_gate.before_receipt.set(consume)
    try:
        # Renew only the native preview. Manual approvals retain their original TTL.
        quote_token = once_gate.verified_quote.set((str(marker),ctx["quote"]))
        try:
            require(context(marker) == (key,current))
            view = restore(marker)
            active_key, refreshed = context(marker)
            require(active_key == key and view.get("status") == "awaiting_confirmation"
                    and view.get("review_id") == refreshed["review"]
                    and all(ctx[k] == v for k,v in refreshed.items() if k not in ("review","record","native")))
            live(ctx)
            out = restore(marker,refreshed["review"])
        finally:
            once_gate.verified_quote.reset(quote_token)
        return {k:v for k,v in out.items() if k in ("state","task_id","status","model","action","region","take","item")}
    finally:
        once_gate.before_receipt.reset(token)


def main():
    parser = argparse.ArgumentParser(allow_abbrev=False)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("pending",allow_abbrev=False)
    for action in ("offer","authorize","check","finish","cancel","recover"):
        cmd = sub.add_parser(action,allow_abbrev=False)
        cmd.add_argument("--state",required=True)
        if action != "cancel":
            cmd.add_argument("--session",required=True)
        if action == "recover":
            cmd.add_argument("--handle",required=True)
        if action == "authorize":
            cmd.add_argument("--approve-once",required=True)
        if action in ("check","finish"):
            cmd.add_argument("--grant",required=True)
        if action == "finish":
            cmd.add_argument("--total",required=True)
            cmd.add_argument("--basis",required=True)
            cmd.add_argument("--checked-ms",required=True,type=int)
    args = parser.parse_args()
    try:
        out = run(args)
    except Exception:
        print(json.dumps(dict(status="check_original" if args.command in ("finish","cancel") else "manual_review",
                              guidance="请核对原单和授权状态。禁止自动重发或重复购买。"),ensure_ascii=False))
        return 1
    if hasattr(account,"snapshot"):
        import safe_log
        safe_log.emit(out)
    else:
        print(json.dumps(out,ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
