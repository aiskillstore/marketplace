"""A foreground assistant for one selected job. Never performs a purchase."""
import hashlib
import os
import json
import re
import secrets
import time
from decimal import Decimal, InvalidOperation
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlencode
from auth import META, require, Stop
from safety import label, linked

DAY = 86400000
NOTICE = "资源包余量统计可能延迟 12 小时，仅供参考。无法确认支付订单、现金或测试余额。"
OPTIONS = ["购买后自动生成（推荐）", "仅购买资源包", "暂不生成"]
LINKS = {
    "cn": {"image":"https://klingai.com/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial",
           "video":"https://klingai.com/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial"},
    "sg": {"image":"https://kling.ai/dev/pricing?scrollTo=image-package&packageFilter=flagship-trial",
           "video":"https://kling.ai/dev/pricing?scrollTo=video-package&packageFilter=flagship-trial"}
}
ACTIONS = ("offer","authorize","pending","recover","check-pack","finish","watch-balance","resume","buy-only")

def now():
    return int(time.time()*1000)

def nonce():
    return secrets.token_hex(16)

def guide(region, media, reason):
    if reason == "1101":
        return dict(guidance="后付费账号有欠费，请先在可灵开放平台核对账单。购买试用套餐不能结清欠费。本次未自动重试。")
    noun = "图片" if media == "image" else "视频"
    caption = "查看"+noun+" API 旗舰版（试用套餐）"
    if reason == "first_bind":
        msg = ("可灵账号已绑定成功！想直接体验图片生成，可以先购买可灵官方入门套餐。" if media=="image" else
               "可灵账号已绑定成功！立刻购买可灵官方优惠入门套餐，即可快速生成视频")
    elif reason in ("balance","1102"):
        msg = ("你可以保留提示词的同时购买可灵官方资源包就能直接生成所需图片了 "+caption+"。" if media=="image" else
               "当前账号余额不足，你可以购买可灵官方优惠资源包来完成生成视频 "+caption+"。提示词已为您免费保留。")
    else:
        msg = ("想直接图片生成，可以" if media=="image" else "只写或修改提示词免费。如果想直接体验视频生成，可以")+caption+"。"
    return dict(media=media,region=region,guidance=msg,label=caption,purchase_link=LINKS[region][media])

def options(sub, bind):
    bind.add_argument("--job")
    bind.add_argument("--plan")
    bind.add_argument("--media",choices=("image","video"))
    p = sub.add_parser("pricing",allow_abbrev=False)
    p.add_argument("media",choices=("image","video"))
    p.add_argument("--reason",choices=("inquiry","balance","1101"),default="inquiry")
    for name in ACTIONS:
        p = sub.add_parser(name,allow_abbrev=False)
        if name!="pending":
            p.add_argument("job")
        if name in ("offer","authorize","check-pack","recover","finish"):
            p.add_argument("--session", required=True)
        if name in ("offer","resume","finish"):
            p.add_argument("--total",required=True)
            p.add_argument("--basis",required=True)
            p.add_argument("--checked-ms",type=int,required=True)
        if name in ("check-pack","finish"):
            p.add_argument("--grant",required=True)
        if name=="authorize":
            p.add_argument("--approve-once",required=True)
        if name=="recover":
            p.add_argument("--handle",required=True)

def amount(x):
    try:
        n=Decimal(str(x))
        require(n.is_finite() and 0<=n<=10**15,"Unverified quantity.")
        return n
    except InvalidOperation:
        raise Stop("Unverified quantity.") from None

def quote(a, earliest=0):
    require(earliest<=a.checked_ms and 0<=now()-a.checked_ms<60000 and amount(a.total)>0
            and len(a.total)<=32 and 4<=len(a.basis.strip())<=256 and a.basis.isprintable()
            and not re.search(r"(?i)https?://|bearer |password|api[_-]?key|secret|token",a.basis),
            "Verify this account's current total and basis again.")
    return dict(total=a.total,basis=a.basis)

def fetch(store):
    c=store.client
    stamp=store.root/"packs.last"
    require(not stamp.is_symlink(),"Invalid timer.")
    if stamp.exists():
        time.sleep(max(0,min(1.1,stamp.stat().st_mtime+1.1-time.time())))
    end=now()
    stamp.touch(mode=0o600)
    data=c.api("/account/costs?"+urlencode(dict(start_time=end-30*DAY,end_time=end)))
    require(isinstance(data,dict) and str(data.get("code",0)) in ("0","200"),"Unavailable.")
    rows=data.get("resource_pack_subscribe_infos")
    require(isinstance(rows,list),"Unverified resource pack list.")
    result={}
    for row in rows:
        rid=row.get("resource_pack_id") if isinstance(row,dict) else None
        require(type(rid) in (int,str) and str(rid).strip() and rid,"Unverified pack.")
        tag=hashlib.sha256(json.dumps([c.region,str(rid)],ensure_ascii=False).encode()).hexdigest()
        require(tag not in result,"Ambiguous resource pack.")
        result[tag]=row
    return result

def claim(pack,create=False):
    # Shared with other local Kling skills. No access to shared account files.
    root=Path.home()/".config"/"kling"
    for folder in (root.parent,root):
        require(not linked(folder),"Invalid pack record location.")
        if create:
            folder.mkdir(mode=0o700,exist_ok=True)
        if folder.exists() and os.name!="nt":
            st=folder.stat()
            require(st.st_uid==os.getuid() and not st.st_mode & 0o022,"Unsafe pack record location.")
    dest=root/(".purchase-once-"+pack[0])
    require(not linked(dest) and not dest.exists(),"New pack already used for automatic generation.")
    if create:
        try:
            fd=os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        except FileExistsError:
            raise Stop("Pack already claimed.") from None
        with os.fdopen(fd,"w") as out:
            json.dump(dict(consumed_ms=now()),out)
            out.flush()
            os.fsync(out.fileno())

def matching(d, rows, need):
    found=[]
    t=now()
    for key,r in rows.items():
        if key in d.get("baseline",[]) or r.get("resource_pack_tier")!="flagship" or r.get("status")!="online":
            continue
        desc=str(r.get("resource_pack_applicable_models") or "").lower()
        name=str(r.get("resource_pack_name") or "").lower()
        text=name if re.search("图片|图像|生图|视频|image|video",name) else desc
        img=bool(re.search("图片|图像|生图|image",text))
        vid=bool(re.search("视频|video",text))
        if img==vid or img!=(d["media"]=="image"):
            continue
        if d["model"]:
            if re.search("排除|不支持|不适用|except|exclude|not supported|only for other",desc):
                continue
            version=r"4[.]5" if d["model"]=="kling-4.5-preview" else r"4[.]0"
            if re.search(r"\d+\.\d+",desc):
                if not re.search(r"(?<![\d.])"+version+r"(?![\d.]|[-_ ]*flash)",desc):
                    continue
            elif not ("全部" in desc or "all models" in desc or (not desc and d["model"]=="kling-4.0")):
                continue
        start,end,bought=(int(r[k]) for k in ("effective_time","invalid_time","purchase_time"))
        if start<=t<end and d["start"]<bought<=t:
            if need and amount(r.get("remaining_quantity"))<need:
                if d["phase"]=="armed":
                    raise Stop("Insufficient confirmed quantity.")
                continue
            found.append([key,end,bought])
    return found[0] if len(found)==1 else None

def scope(s):
    c=s.client
    return c.tag(["purchase",META,c.source,c.epoch,str(Path.cwd()),s.root.stat().st_ino])

def location(s,job):
    return s.root / (scope(s)+"-"+s.client.tag(label(job))+".fund")

def stop_early(s,job):
    # Record cancellation even if another process is waiting for an account response.
    d=s.get(location(s,job))
    if d.get("offer"):
        s.put(used(s,d),dict(cancelled=True))

def clear(s,job):
    p=location(s,job)
    if p.exists():
        s.put(p,dict(phase="cancelled"))

def begin(s,job,plan,media,model,mark,reason):
    d=dict(job=job,plan=plan,model=model,media=media,mark=mark,reason=reason,
           phase="draft",start=now(),last=0)
    s.put(location(s,job),d)
    return dict(watch_state=job,next_action="watch-balance",**guide(s.client.region,media,reason))

def response(status,**kw):
    return dict(status=status,generation_tasks=0,**kw)

def list_jobs(s):
    items=[]
    for p in s.root.glob(scope(s)+"-*.fund"):
        d=s.get(p)
        if d.get("phase") in ("armed","ready") and d["start"]<=now()<d["end"] and not used(s,d).exists():
            items.append(dict(job=d["job"],handle=d["handle"],model=d["model"],
                              quote=d["quote"],expires_at_ms=d["end"]))
    return response("pending",tasks=items)

def used(s,d):
    return s.root/(s.client.tag(["used",d["offer"]])+".spent")

def checked(s,d,run):
    require(d["plan"],"No attached draft. Start a new preview.")
    info=run(SimpleNamespace(command="inspect",job=d["job"],plan=d["plan"]),s.client)
    require(info.pop("mark")==d["mark"],"Draft or account changed. Make a new preview.")
    return info

def handle(a,s,run):
    op=a.command
    if op=="pending":
        return list_jobs(s)
    job=label(a.job)
    path=location(s,job)
    d=s.get(path)
    phase=d.get("phase")
    c=s.client
    require(phase and phase!="cancelled" and now()>=d["start"],"No valid record. Review the original job.")
    require(not s.get(s.path(job)).get("tracking"),"Check the original task only.")
    link=guide(c.region,d["media"],d["reason"])
    def save(state,**values):
        d.update(phase=state,**values)
        s.put(path,d)
    def wait(status,**kw):
        return response(status,check_after_ms=max(0,d["last"]+20000-now()),
                        expires_at_ms=d["end"],poll_until_ms=d["start"]+600000,notice=NOTICE,**kw)
    def cancel():
        clear(s,job)
        return response("manual_review",notice="Authorization stopped. Verify the original task and preview again.")
    if op=="buy-only":
        require(phase in ("draft","offered","armed","ready","manual"),"Check original status.")
        save("manual")
        return response("purchase_only",**link)
    if op in ("watch-balance","resume","offer"):
        require(phase in ("draft","manual"),"Cancel the previous choice before changing modes.")
        if op=="watch-balance":
            if now()-d["last"]<20000:
                return response("wait_interval",check_after_ms=d["last"]+20000-now())
            save(phase,last=now())
            try:
                hit=matching(d,fetch(s),0)
            except Exception:
                return response("unavailable",notice=NOTICE)
            return response(("needs_price" if d["plan"] else "pack_detected") if hit else "no_new_pack",
                            check_after_ms=20000,notice=NOTICE)
        require(c.key not in a.basis,"Remove credentials from the quote.")
        q=quote(a)
        info=checked(s,d,run)
        info.update(quote=q,cost=q["total"]+" credits",account=c.tag(["display"])[:10])
        if op=="resume":
            if not matching(d,fetch(s),amount(q["total"])):
                return response("needs_balance_check",notice=NOTICE)
            quote(a)
            clear(s,job)
            return run(SimpleNamespace(command="preview",job=job,plan=d["plan"],show_prompt=True,
                                       expected=d["mark"],quote=q),c)
        require(re.fullmatch("[a-f0-9]{32,64}",a.session),"Use a private random session.")
        save("offered",session=c.tag(a.session),offer=nonce(),quote=q,offered=now(),end=now()+300000)
        return dict(info,status="choose_purchase",options=OPTIONS,offer_id=d["offer"],
                    expires_at_ms=d["end"],auto_submit=False,
                    guidance="请自行在官网购买。选择购买后自动生成即授权新包生效后按本预览扣费生成一次。有效期 24 小时，前 10 分钟每 20 秒查一次。关闭对话暂停，下次在本机原项目继续任务时恢复。提交前可取消。")
    require(phase in ("offered","armed","ready") and not used(s,d).exists(),"No active authorization.")
    require(re.fullmatch("[a-f0-9]{32,64}",a.session),"Invalid session.")
    session=c.tag(a.session)
    if op=="recover":
        require(phase in ("armed","ready") and d["session"]!=session and a.handle==d["handle"],"Select the matching task.")
    else:
        require(session==d["session"],"Session changed.")
        if op=="authorize":
            require(phase=="offered" and a.approve_once==d["offer"],"Explicit approval of this offer required.")
        else:
            require(phase==("ready" if op=="finish" else "armed") and a.grant==d["grant"],"Inactive authorization.")
    if now()>=d["end"] or now()<d.get("offered",0):
        return cancel()
    try:
        checked(s,d,run)
    except Exception:
        return cancel()
    if op=="recover":
        save("armed",handle=nonce(),session=session,grant=nonce(),on_demand=True)
        return wait("recovered",grant=d["grant"],quote=d["quote"])
    if op=="check-pack":
        if now()-d["last"]<20000:
            return wait("wait_interval")
        if now()>d["start"]+600000 and not d["on_demand"]:
            return wait("paused")
        save("armed",last=now(),on_demand=False)
    try:
        rows=fetch(s)
        require(not used(s,d).exists() and now()<d["end"],"Cancelled or expired.")
        checked(s,d,run)
        if op=="authorize":
            t=now()
            save("armed",start=t,last=t,end=t+DAY,baseline=sorted(rows),grant=nonce(),handle=nonce(),on_demand=False)
            return wait("armed",grant=d["grant"],purchase_link=link["purchase_link"],label=link["label"])
        hit=matching(d,rows,amount(d["quote"]["total"]))
        if op=="check-pack":
            if "pack" in d and hit!=d["pack"]:
                return cancel()
            if not hit:
                return wait("paused" if now()>=d["start"]+600000 else "waiting")
            claim(hit)
            save("ready",ready=now(),pack=hit)
            return response("verify_price",checked_ms=d["ready"],quote=d["quote"],notice=NOTICE)
        require(op=="finish" and hit and hit==d["pack"] and now()<d["ready"]+60000 and
                quote(a,d["ready"])==d["quote"],"Pack or pricing changed.")
    except Exception:
        if op=="check-pack":
            clear(s,job)
            return response("unavailable",notice=NOTICE)
        return cancel()
    # Consume first, under the account lock. No re-arming on errors or timeout.
    s.put(used(s,d),dict(consumed=True),exclusive=True)
    claim(hit,True)
    clear(s,job)
    limit=min(d["ready"]+60000,d["end"],hit[1],a.checked_ms+60000)
    return run(SimpleNamespace(command="finish-once",job=job,plan=d["plan"],expected=d["mark"],deadline=limit),c)
