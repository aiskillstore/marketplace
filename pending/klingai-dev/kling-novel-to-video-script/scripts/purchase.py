"""Local account-bound drafts. Polling only reads resources and rebuilds previews."""
import argparse
import hashlib
import hmac
import json
from pathlib import Path
import re
import secrets
import shutil
import sys
import time
from decimal import Decimal
import account
import jobs
import packs
import trial_pricing

SECURE = hasattr(account, "snapshot")
KIND = account.USER_AGENT.split("/")[0]
BOARD = KIND == "kling-editable-storyboard"
CHAR = KIND == "kling-character-refs"
NATIVE_REVIEW = not (CHAR or BOARD)
COST = ("usage","billing","billing_info","cost","credits","actual_cost","usage_info",
        "unit_deduction","final_unit_deduction","final_balance_deduction")


def options(parser):
    parser.add_argument("--bind-first", action="store_true", help="同意首次绑定后保存草稿，绝不提交生成")
    parser.add_argument("--estimated-credits", help="已核实的本次单项总积分")
    parser.add_argument("--price-source", help="本次报价依据、规格和日期")


def quote(args):
    value = getattr(args,"estimated_credits",None)
    basis = (getattr(args,"price_source",None) or "").strip()
    if value is None and not basis:
        return None
    if not re.fullmatch(r"\d{1,10}(?:\.\d{1,10})?",value or "") or Decimal(value)<=0 or not basis:
        raise ValueError("请同时提供本次正数总积分和适用报价依据。")
    if SECURE:
        import safe_log
        safe_log.check_content(basis)
    return dict(estimated_credits=value,basis=basis,pool="图片" if args.action=="image" else "视频")


def digest(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()


def identity(key,source):
    if SECURE:
        active,origin,stamp=account.snapshot()
        if (key,source)!=(active,origin):
            raise ValueError("账号已变更，请重新预览。")
    elif source=="credentials":
        f=account.config_dir()/".credentials"
        stamp=[f.stat().st_ino,f.stat().st_mtime_ns] if f.exists() else None
    else:
        stamp=None
    return digest([account.USER_AGENT,account.region(),source,stamp])


def tag(key,record):
    return hmac.new(key.encode(),("kling-purchase-v1:"+digest(record)).encode(),hashlib.sha256).hexdigest()


def save(marker,record,key,create=False):
    if marker.is_symlink():
        raise ValueError("请使用非链接的独立恢复记录。")
    marker.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    jobs.save(marker,dict(record,signature=tag(key,record)),create=create)


def read(marker):
    if not marker.name.endswith((".bind.json",".funding.json")) or marker.is_symlink():
        raise ValueError("请使用本次返回的恢复记录。")
    record=json.loads(marker.read_text(encoding="utf-8"))
    signature=record.pop("signature","")
    key,source=account.key_and_source()
    if (not key or not isinstance(signature,str) or not hmac.compare_digest(tag(key,record),signature)
            or record["identity"]!=identity(key,source) or record["marker"]!=str(marker)
            or record["cwd"]!=str(Path.cwd()) or record["region"]!=account.region()):
        raise ValueError("账号、区域、版本、目录或草稿已变化，请重新核对并预览。")
    return record,key


def result(marker,draft):
    return dict(next_action="watch-balance",watch_state=str(marker),wait_seconds=600,
                draft_saved=draft,requires_new_approval=True,auto_submit=False)


def start(area,media,draft=None,credentials=None):
    key,source=credentials or (account.snapshot()[:2] if SECURE else account.key_and_source())
    if draft and (sensitive(draft["options"],key) or path_for(draft["path"])!=Path(draft["path"])):
        raise ValueError("草稿路径或内容不符合保存条件，请重新预览。")
    if not key or area!=account.region() or source not in ("credentials","system"):
        return {}
    if draft:
        marker=Path(draft["path"]+".bind.json")
    else:
        marker=account.config_dir()/("first-"+secrets.token_hex(12)+".bind.json")
    now=packs.now_ms()
    rec=dict(draft or {},region=area,media=media,marker=str(marker),identity=identity(key,source),
             cwd=str(Path.cwd()),since=now,created=now,stage="bound")
    save(marker,rec,key,True)
    return result(marker,bool(draft))


def path_for(raw):
    if SECURE:
        return jobs.checked_path(raw)
    if Path(raw).is_symlink():
        raise ValueError("请使用非链接的任务记录。")
    return Path(raw).resolve()


def args_copy(args):
    skip={"dry_run","bind_first","confirmed_model","submit_approved","retry_unknown",
          "asset_summary","prompt_snapshot","model_info","model_selection","source_receipt","region"}
    return json.loads(json.dumps({k:v for k,v in vars(args).items() if k not in skip and not k.startswith("_")},default=str))


def sensitive(opts,key):
    raw=json.dumps(opts,ensure_ascii=False)
    return (bool(key and key in raw) or bool(re.search(r'https?://[^" ]*[?#@]|bearer\s+|api[_-]?key\s*[:=]',raw,re.I))
            or (SECURE and "://" in raw))


def prepare(args,body,route,raw_path,key,area):
    """Called after the native payload and route have been validated, before any paid call."""
    path=path_for(raw_path)
    binding=getattr(args,"bind_first",False)
    restoring=getattr(args,"_restoring",None)
    if binding and (key or args.dry_run or getattr(args,"confirmed_model",None) or
                    getattr(args,"submit_approved",None) or getattr(args,"retry_unknown",False) or restoring):
        raise ValueError("首次绑定只用于未绑定的草稿，不能附带提交或重试参数。")
    quoted=quote(args)
    if getattr(args,"bind_first",False) and SECURE:
        import safe_log
        safe_log.check_content(getattr(args,"estimate",None))
    if args.dry_run and not restoring:
        return
    opts=args_copy(args)
    if sensitive(opts,key):
        if binding or restoring:
            raise ValueError("请用本地素材和不含凭据的报价依据保存草稿。")
        return
    draft=dict(path=str(path),options=opts,payload=digest(body),route=route,
               model=route.rsplit("/",1)[-1],quote=quoted)
    if restoring:
        rec=restoring
        active,source=account.key_and_source()
        if (not active or active!=key or area!=rec["region"] or identity(key,source)!=rec["identity"]
                or draft["payload"]!=rec["payload"] or route!=rec["route"] or str(path)!=rec["target"]
                or quoted!=rec["quote"]):
            raise ValueError("账号、素材、内容、模型或价格已变化，请重新核价预览。")
        args._verified=True
    args._purchase=draft
    if not binding:
        return
    prior=Path(str(path)+".review.json")
    if prior.is_symlink():
        raise ValueError("请使用未占用的任务路径。")
    old=json.loads(prior.read_text(encoding="utf-8")) if prior.exists() else {}
    if path.exists() or Path(str(path)+".bind.json").exists() or old.get("used") or old.get("credential") or old.get("binding"):
        raise ValueError("请使用未占用的首次绑定任务路径，保留原有记录。")
    media=trial_pricing.media_of(route)
    if not media:
        raise ValueError("仅图片和视频生成可关联首次购买。")
    if SECURE:
        import review,safe_log
        safe_log.check_content(body.get("prompt") or next((x.get("text") for x in body.get("contents",[]) if x.get("type")=="prompt"),None))
        bound=review.bind()
        if bound.get("first_bind"):
            trial_pricing.show_bound(area,media,**start(area,media,draft))
        raise SystemExit(0)
    node=shutil.which("node")
    if not node:
        raise ValueError("浏览器绑定需要 Node.js 18+")
    raise SystemExit(trial_pricing.bind_with_node(node,Path(__file__).with_name("bind.mjs"),media,draft=draft))


def capture(args,path,state,key):
    """Bind private arguments to a specific external task, without copying its media."""
    draft=getattr(args,"_purchase",None)
    if not draft or getattr(args,"retry_unknown",False):
        return
    active,source=account.key_and_source()
    if active!=key or state["region"]!=account.region() or str(path.resolve())!=draft["path"]:
        raise ValueError("账号、任务或区域变化，未提交。")
    marker=Path(draft["path"]+".funding.json")
    rec=dict(draft,identity=identity(key,source),region=state["region"],marker=str(marker),
             cwd=str(Path.cwd()),media=trial_pricing.media_of(draft["route"]),
             external=state["external_task_id"],created=packs.now_ms(),stage="pending")
    save(marker,rec,key,True)


def has_cost(state):
    return any(state.get(k) not in (None,False,0,"","0","0.0",{},[]) for k in COST)


def notice(path,state,exc,row=None):
    if exc.info.get("billing_reason") not in ("1102","balance") or has_cost(state) or has_cost(row or {}):
        return
    marker=Path(str(path.resolve())+".funding.json")
    if not marker.is_file() or marker.is_symlink():
        return
    rec,key=read(marker)
    if rec["stage"] not in ("pending","refused") or rec["external"]!=state.get("external_task_id") or rec["media"]!=exc.info["media"]:
        return
    if row is not None:
        if str(row.get("id"))!=str(state.get("task_id")) or state.get("status") in ("succeeded","succeed"):
            return
        state.update(status="failed",billing_reason=exc.info["billing_reason"])
        jobs.save(path,state)
    rec.setdefault("since",packs.now_ms())
    rec["stage"]="refused"
    save(marker,rec,key)
    exc.info.update(result(marker,True))


def failed(path,row,state,media):
    try:
        trial_pricing.failed(row,state,media)
    except trial_pricing.BillingNotice as exc:
        notice(path,state,exc,row)
        raise


def target(rec):
    if rec["stage"] not in ("bound","refused"):
        raise ValueError("请查原任务，未确认余额不足。")
    if "options" not in rec:
        return None
    path=Path(rec["path"])
    dest=path
    if rec["stage"]=="refused":
        state=json.loads(path.read_text(encoding="utf-8"))
        if (state.get("status") not in ("rejected","failed") or state.get("billing_reason") not in ("1102","balance")
                or state.get("external_task_id")!=rec["external"] or state.get("region")!=rec["region"]
                or state.get("artifact") or has_cost(state)):
            raise ValueError("请核对原单和账单，未恢复提交。")
        if BOARD:
            dest=path.with_name(rec["options"]["action"]+"-v"+str(state["take"]+1)+".json")
        else:
            dest=path.with_name(path.stem+".resume.json")
    if dest.exists() or dest.is_symlink():
        raise ValueError("已有任务记录，请用 collect 查询，不能重复提交。")
    return dest


def card(marker,submit,approval=None,evidence=None,updated=None):
    with jobs.state_lock(marker):
        rec,key=read(marker)
        dest=target(rec)
        if dest is None:
            raise ValueError("单独绑定没有草稿，请先开始创作。")
        if account.credential_status(rec["region"],key)!="accepted":
            raise ValueError("当前账号未通过验证，请核对授权。")
        now=packs.now_ms()
        if updated:
            rec["quote"]=updated
            rec["options"].update(estimated_credits=updated["estimated_credits"],price_source=updated["basis"])
            if "estimate" in rec["options"]:
                rec["options"]["estimate"]=None
            rec["created"]=now
        import once_gate
        priced=bool(rec["quote"] and (0<=now-rec["created"]<packs.DAY or once_gate.verified_quote.get() == (str(marker),rec["quote"])))
        enough=not evidence or evidence["status"]=="pack_active"
        token=rec.pop("approval",None)
        if approval is not None and (not priced or updated or not token or approval!=token["id"]
                or not 0<=now-token["issued"]<900000):
            raise ValueError("确认编号已失效，须重新核对预览及费用。")
        rec["target"]=str(dest)
        save(marker,rec,key)  # Invalidate the previous confirmation even on interruption.
        args=argparse.Namespace(**rec["options"])
        args.bind_first=False
        args._restoring=rec
        args._review_scope=token["scope"] if approval else secrets.token_hex(24)
        if BOARD:
            args.project=Path(args.project)
        else:
            args.state=str(dest)
        if NATIVE_REVIEW:
            args.dry_run=not (priced and enough)
            args.submit_approved=token["native"] if approval else None
        else:
            args.dry_run=not bool(approval)
            args.confirmed_model=rec["model"] if approval else None
            args.retry_unknown=False
        out=submit(args)
        if not getattr(args,"_verified",False):
            raise ValueError("未完成原任务校验。")
        out["state"]=str(dest)
        if approval:
            return {k:v for k,v in out.items() if k not in ("payload_sha256","credential_sha256","guard","request_sha256")}
        native=out.pop("review_id",None)
        if evidence:
            out["funding"]=evidence
        unit="图片" if rec["media"]=="image" else "视频"
        guidance=("检测到新的"+unit+"资源包已生效，已恢复上次的创作任务。请核对以下预览和费用。"
                  if evidence else "已恢复创作任务，未核实到账情况。请先核对额度、预览和费用。")
        out.update(quote=rec["quote"],guidance=guidance,generation_tasks=0,requires_new_approval=True,
                   generation_retried=False,planned_tasks=1)
        if not priced:
            out.update(status="needs_price",options=["重新核价","暂不生成"])
            out["guidance"]+="报价缺失或已过期，请先核价。"
        elif not enough:
            out.update(status="needs_balance_check",options=["继续查询","暂不生成"])
            out["guidance"]+="余量尚未显示足够本次使用，请核对控制台，无需重复购买。"
        else:
            if NATIVE_REVIEW and not native:
                raise ValueError("请核对当前账号和报价。")
            token=dict(id=secrets.token_hex(16),native=native,scope=args._review_scope,issued=now)
            rec["approval"]=token
            save(marker,rec,key)
            out.update(status="awaiting_confirmation",review_id=token["id"],expires_at_ms=now+900000,
                       confirm_label="确认生成"+unit,options=["确认生成"+unit,"修改提示词","暂不生成"])
        return out


def snapshot(area,key,media,model,since=None,needed=0):
    now=packs.now_ms()
    rows=packs.fetch(area,key,now-30*packs.DAY,now)
    return dict(packs.inspect(rows,media,model,since,needed,now),region=area,window_days=30)


def watch(marker,wait,submit):
    if not 0<=wait<=1800:
        raise ValueError("请在 0 至 1800 秒内设置等待时间。")
    deadline=time.monotonic()+wait
    with jobs.state_lock(Path(str(marker)+".watch")):
        while True:
            rec,key=read(marker)
            dest=target(rec)
            needed=Decimal((rec.get("quote") or {}).get("estimated_credits","0"))
            try:
                data=snapshot(rec["region"],key,rec["media"],rec.get("model"),rec["since"],needed)
            except PermissionError:
                raise
            except (OSError,ValueError):
                data=dict(status="unavailable",generation_tasks=0)
            if data.get("new_active_packs"):
                if dest is None:
                    read(marker)
                    unit="图片" if rec["media"]=="image" else "视频"
                    return dict(data,status="pack_detected",draft_saved=False,
                                guidance="检测到新的"+unit+"资源包已生效，可以开始创作。",
                                options=["开始创作","暂不创作"])
                return card(marker,submit,evidence=data)
            left=deadline-time.monotonic()
            if left<=0:
                data["guidance"]="尚未核实适用资源包到账。请核对控制台，无需重复购买。"
                return data
            time.sleep(min(20,left))


def dispatch(submit):
    if sys.argv[1:2] not in (["balance"],["watch-balance"],["resume"],["cancel-resume"]):
        return False
    action=sys.argv[1]
    if SECURE:
        import safe_log
        parser=safe_log.Parser(allow_abbrev=False,prog=action)
    else:
        parser=argparse.ArgumentParser(allow_abbrev=False,prog=action)
    if action=="balance":
        parser.add_argument("--media",choices=("video","image"),required=True)
        parser.add_argument("--model",choices=("4.0","4.5","3omni") if KIND.endswith("short-kling45") else ("4.0","4.5"),default="4.0")
    else:
        parser.add_argument("--state",required=True)
    if action=="watch-balance":
        parser.add_argument("--wait",type=int,default=600)
    if action=="resume":
        parser.add_argument("--submit-approved")
        parser.add_argument("--estimated-credits")
        parser.add_argument("--price-source")
    args=parser.parse_args(sys.argv[2:])
    if action=="balance":
        key,_=account.key_and_source()
        if not key or (args.media=="image" and args.model!="4.0"):
            raise ValueError("请核对账号及媒体类型。")
        out=snapshot(account.region(),key,args.media,{"4.0":"kling-4.0","4.5":"kling-4.5-preview","3omni":"kling-3.0-omni"}[args.model])
    else:
        marker=Path(args.state).absolute()
        if marker.is_symlink() or not marker.is_file():
            raise ValueError("请使用原恢复记录。")
        marker=marker.resolve()
        if action=="watch-balance":
            out=watch(marker,args.wait,submit)
        elif action=="cancel-resume":
            with jobs.state_lock(marker):
                rec,key=read(marker)
                rec.pop("approval",None)
                save(marker,rec,key)
            out=dict(status="cancelled",generation_tasks=0)
        else:
            rec,_=read(marker)
            args.action=rec.get("options",{}).get("action")
            out=card(marker,submit,args.submit_approved,updated=quote(args))
    if SECURE:
        import safe_log
        safe_log.emit(out)
    else:
        print(json.dumps(out,ensure_ascii=False))
    return True
