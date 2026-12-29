"""Plan a single shot, authorize it once, and retrieve it without resubmission."""
import argparse
import funding
from types import SimpleNamespace
from auth import META
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile
import time
from urllib.parse import urlencode
from auth import Client, Stop, Balance, Denied, require, VERSION
import hashlib
from binding import connect
from safety import save_result, plan, label, linked, dimensions
import base64

MODERN = "kling-4.5-preview"
BASE = "kling-4.0"
RATIOS = ("16:9","9:16","1:1","2:3","3:2","3:4","4:3","21:9")


def evidence_path(client, store):
    return store.root / (client.tag(["access",client.source,client.epoch,MODERN,client.operation]) + ".json")


def remember(client, store, allowed):
    try:
        store.put(evidence_path(client,store),{"at":int(time.time()),"allowed":allowed})
    except (OSError,Stop):
        pass


def entitlement(client, store):
    if client.region != "cn":
        return "unsupported"
    if not client.key:
        return "unknown"
    now = int(time.time())
    try:
        rec = store.get(evidence_path(client,store)) if store else {}
        if rec and not 0 <= now-rec["at"] < 900:
            rec = {}
        if rec.get("allowed") is False:
            return "denied"
        raw = os.getenv("KLING_45_ACCESS")
        if raw is not None:
            require(len(raw)<=2048,"Invalid evidence.")
            data = json.loads(raw)
            flags = [data[k] for k in (("text-video",) if client.operation=="text-video" else ("frames","animate","trial")) if k in data]
            if (flags and all(type(x) is bool and x is flags[0] for x in flags)
                    and data["region"] == "cn" and type(data["checked_at"]) is int
                    and 0 <= now-data["checked_at"] < 900
                    and hmac.compare_digest(data["key_sha256"], hashlib.sha256(client.key.encode()).hexdigest())):
                return "granted" if flags[0] else "denied"
            return "unknown"
        return "granted" if rec.get("allowed") is True else "unknown"
    except (Stop, OSError, AttributeError, TypeError, KeyError, ValueError, RecursionError):
        return "unknown"


def compose(client,store,action,spec,prompt,refs):
    require(isinstance(prompt,str) and prompt.strip() and not re.search(
        r"(?i)https?://|bearer\s+|(?:token|password|api[_-]?key|secret)\s*[:=]",prompt),
        "Provide a prompt without links or secrets.")
    require(not client.key or client.key not in prompt,"Remove credentials.")
    choice = spec.get("model","auto")
    require(choice in ("auto","4.0","4.5"), "Use auto, 4.0 or 4.5.")
    contents = [dict(type="prompt",text=prompt)]
    total = 0
    valid_frames = True
    require(len(refs)<=10,"Maximum ten images.")
    for role, tag, data in refs:
        total += len(data)
        require(total<=90*1024*1024,"Reduce image sizes.")
        w,h = dimensions(data)
        valid_frames &= min(w,h)>=300 and max(w,h)*2<=min(w,h)*5
        contents.append(dict(type=role,id=tag,url=base64.b64encode(data).decode("ascii")))
    if action=="image":
        ratio = spec.get("aspect_ratio","16:9")
        require(ratio in RATIOS and choice!="4.5","Use Image 4.0 with a supported ratio.")
        cfg = dict(result_type="single",n=1,resolution="2k",aspect_ratio=ratio)
        return BASE,"Still image. Kling Image 4.0.",dict(settings=cfg,contents=contents)
    require(not refs or refs[0][0]=="first_frame","Select a first frame.")
    res = spec.get("resolution","1080p")
    dur = spec.get("duration",5)
    client.operation = "frames" if refs else "text-video"
    access = entitlement(client,store)
    compatible = (valid_frames and res in ("480p","1080p")
                  and sum(22 if c.isascii() else 52 for c in prompt)<=52000*22)
    if choice=="4.0":
        model, why = BASE, "4.0 requested."
    elif choice=="4.5":
        require(compatible and access not in ("unsupported","denied"),
                "4.5 unavailable. Offer a separate 4.0 preview.")
        model, why = MODERN, "Explicit 4.5. Access "+access+"."
    elif compatible and access=="granted":
        model, why = MODERN, "Compatible with confirmed 4.5 access."
    else:
        model, why = BASE, ("4.5 access "+access+"." if compatible else "4.5 input requirements not met.")
    modern = model==MODERN
    require(type(dur) is int and 3<=dur<=(45 if modern else 30),
            "Review duration. Use 3–45 seconds for 4.5 or 3–30 for 4.0. No automatic cut.")
    require(res in (("480p","1080p") if modern else ("720p","1080p","4k")),
            "Unsupported resolution. Review options before changing the plan.")
    cfg = dict(duration=dur,resolution=res)
    if modern:
        cfg["prompt_mode"]="director"
    if not refs:
        ratio=spec.get("aspect_ratio","16:9")
        require(ratio in ("16:9","9:16","1:1"),"Choose a supported text video ratio.")
        cfg["aspect_ratio"]=ratio
        return model,why,dict(settings=cfg,prompt=prompt)
    return model,why,dict(settings=cfg,contents=contents)


def private_root():
    root = Path.home() / ".kling-documentary-video-generator"
    root.mkdir(mode=0o700, exist_ok=True)
    st = root.stat()
    require(not linked(root) and (os.name == "nt" or
            (st.st_uid == os.getuid() and st.st_mode & 0o077 == 0)), "Private storage required.")
    return root


class Ledger:
    def __init__(self, client):
        client.authorized()
        self.client = client
        self.root = private_root()

    def path(self, job):
        return self.root / (self.client.tag(["job",str(Path.cwd()),label(job)]) + ".json")

    def get(self, path):
        require(not path.is_symlink(), "Invalid record path.")
        if not path.exists():
            return {}
        obj = json.loads(path.read_text("utf-8"))
        mac = obj.pop("mac")
        require(hmac.compare_digest(mac,self.client.tag([path.name,obj])), "Invalid local record.")
        return obj

    def put(self, path, obj, exclusive=False):
        signed = dict(obj, mac=self.client.tag([path.name,obj]))
        with tempfile.NamedTemporaryFile(dir=self.root, delete=False) as f:
            stage = Path(f.name)
            f.write(json.dumps(signed).encode())
            f.flush()
            os.fsync(f.fileno())
        try:
            if exclusive:
                os.link(stage,path)
            else:
                os.replace(stage,path)
        except FileExistsError:
            raise Stop("Pending or duplicate operation. Check the original job.")
        finally:
            stage.unlink(missing_ok=True)


def ident(value):
    require(type(value) in (str,int) and re.fullmatch(r"[A-Za-z0-9_.:-]{1,160}",str(value)),
            "Invalid response identifier.")
    return str(value)


def task(client, rec):
    tid, ext = rec.get("task"),rec["tracking"]
    query = {"task_ids":tid} if tid else {"external_task_ids":ext}
    rows = client.api("/tasks?" + urlencode(query))
    require(isinstance(rows,list) and len(rows)==1, "Cannot confirm original job. Check status later. Do not resubmit.")
    row = rows[0]
    echo = row.get("external_id") or row.get("external_task_id")
    require((not tid or ident(row.get("id")) == tid) and (echo == ext or (tid and not echo)),
            "Task identity mismatch.")
    return row


def collect(client, store, job, save):
    path = store.path(job)
    rec = store.get(path)
    require(rec.get("tracking"), "No submission for this job, account and region.")
    row = task(client, rec)
    rec["task"] = ident(row.get("id"))
    status = row.get("status")
    require(status in ("submitted","processing","failed","succeeded"), "Check this task later.")
    result = dict(job=job,status=status,model=rec["model"],task_id=rec["task"])
    if row.get("billing"):
        rows = row["billing"] if isinstance(row["billing"],list) else [row["billing"]]
        result["billing"] = [{k:v for k,v in item.items() if k in ("amount","currency","price","unit","charge_type","discount")
                              and re.fullmatch(r"[A-Za-z0-9_.-]{1,24}",str(v))} for item in rows if isinstance(item,dict)]
    if status == "succeeded":
        usage = row.get("usage")
        if isinstance(usage, dict):
            result["usage"] = {k:v for k,v in usage.items() if k in ("output_duration","image_count","output_count")
                               and re.fullmatch(r"[0-9.]{1,24}", str(v))}
    store.put(path,rec)
    gate = store.root / rec["gate"]
    if store.get(gate).get("tracking") == rec["tracking"] and status in ("failed","succeeded"):
        gate.unlink(missing_ok=True)
    if status=="failed":
        code=str(row.get("error_code") or "")
        if not code and any(row.get(key)=="余额不足" for key in ("message","status_msg","task_status_msg")):
            code="balance"
        if code in ("1101","1102","balance") and not any(row.get(key) for key in
                ("billing","usage","cost","credits","outputs","output","result","actual_cost","unit_deduction",
                 "final_unit_deduction","final_balance_deduction","billing_info","usage_info")):
            result.update(billing_reason=code,reconcile_original=True,
                          **funding.guide(client.region,rec["kind"],code))
    if save and status == "succeeded":
        result["file"] = save_result(row,rec,job)
    return result


def run(args, client):
    job = label(args.job)
    store = None if args.command == "check" else Ledger(client)
    if store:
        path = store.path(job)
        rec = store.get(path)
        if args.command == "status":
            return collect(client, store, job, args.download)
        if rec.get("tracking"):
            raise Stop("Job already submitted. Use status, never resend. Original task: "+rec.get("task","verify by job"))
        if args.command in ("cancel","preview"):
            funding.clear(store,job)
            path.unlink(missing_ok=True)
        if args.command == "cancel":
            return dict(status="cancelled",generation_tasks=0)
        if args.command == "submit":
            require(args.confirm_charge is True and rec.get("review") and
                    hmac.compare_digest(rec["review"],args.submit_approved), "Preview and confirm the exact task first.")
            funding.clear(store,job)
            path.unlink()
    spec = plan(args.plan)
    require(not client.key or client.key not in json.dumps(spec,ensure_ascii=False),
            "Remove credentials from the plan.")
    import project
    action, prompt, refs, revision = project.prepare(spec)
    model, reason, body = compose(client,store,action,spec,prompt,refs)
    cfg = body["settings"]
    endpoint = ("/image-generation/" if action == "image" else "/image-to-video/" if refs else "/text-to-video/") + model
    info = dict(job=job, action=action, model=model, reason=reason, region=client.region, settings=cfg,
                planned_tasks=1, generation_tasks=0, cost="One billable task. Live credit quote unavailable.",
                roles=[{"role":x["type"],"id":x["id"]} for x in body.get("contents",[]) if "id" in x])
    if not store:
        if getattr(args,"attach",False):
            info["draft"]=hashlib.sha256(json.dumps([spec,prompt,[(r,t,hashlib.sha256(b).hexdigest()) for r,t,b in refs]],sort_keys=True).encode()).hexdigest()
        return dict(info,status="check_only")
    gate = client.tag(["request",endpoint,body]) + ".pending"
    require(not (store.root / gate).exists(), "Identical request pending. Check the original job.")
    mark = client.tag([META, client.source, client.epoch, job, gate, spec, reason, revision])
    if args.command=="inspect":
        return dict(info,mark=mark,prompt=prompt,assets=spec.get("refs",[spec[t] for t in ("anchor","last") if t in spec]))
    require(getattr(args,"expected",mark)==mark,"Task changed. Preview again.")
    if args.command == "preview":
        if getattr(args,"quote",None):
            info.update(cost=args.quote["total"]+" credits",quote=args.quote)
        if args.show_prompt:
            info["prompt"] = prompt
        approval = secrets.token_hex(16)
        store.put(path,dict(review=approval,created=int(time.time()),mark=mark))
        return dict(info, status="awaiting_confirmation", review_id=approval, valid_seconds=900,
                    next_action="Show the full preview. Stop and wait for a new user reply approving this charge.")
    if args.command=="finish-once":
        require(funding.now()<args.deadline and not rec.get("review"),"Authorization expired or changed.")
        path.unlink(missing_ok=True)
        rec=dict(mark=mark,created=int(time.time()))
    if rec.get("mark") != mark or not 0 <= time.time()-rec["created"] < 900:
        raise Stop("Review missing, changed or expired. Preview again.")
    require(0 <= time.time()-rec["created"] < 900 and not path.exists(),
            "Review changed. Preview again.")
    tracking = secrets.token_hex(16)
    pending = store.root / gate
    store.put(pending,dict(tracking=tracking),exclusive=True)
    sent = dict(kind=action,gate=gate,tracking=tracking,model=model,settings=cfg)
    try:
        store.put(path,sent)
    except Exception:
        pending.unlink(missing_ok=True)
        raise
    try:
        if args.command=="finish-once":
            require(funding.now()<args.deadline,"Authorization expired.")
        row = client.api(endpoint,dict(body,options={"external_task_id":tracking}))
        echo = row.get("external_id") or row.get("external_task_id")
        require(not echo or echo == tracking, "Receipt mismatch.")
        sent["task"] = ident(row.get("id"))
        store.put(path,sent)
        if model == MODERN and row.get("status") in ("submitted","processing","succeeded"):
            remember(client,store,True)
    except Balance as exc:
        store.put(path, {"declined":True})
        pending.unlink(missing_ok=True)
        code=str(exc)
        note=funding.begin(store,job,args.plan,action,model,mark,code) if code=="1102" else funding.guide(client.region,action,code)
        return dict(status="rejected",billing_reason=code,generation_retried=False,requires_new_approval=True,job=job,**note)
    except Denied:
        remember(client,store,False)
        store.put(path, {"declined":True})
        pending.unlink(missing_ok=True)
        raise
    except Exception:
        raise Stop("Submission not verified. Use status for this job and reconcile in Kling. Never resubmit.") from None
    return dict(job=job,status="submitted",model=model,task_id=sent["task"],generation_tasks=1)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2,"Invalid arguments. Use --help.\n")


def main():
    parser = Parser(description=__doc__,allow_abbrev=False)
    parser.add_argument("--skill-version",choices=[META["version"]],default=META["version"])
    sub = parser.add_subparsers(dest="command",required=True)
    bind=sub.add_parser("bind",allow_abbrev=False)
    funding.options(sub,bind)
    bind.add_argument("--consent", action="store_true", required=True)
    sub.add_parser("auth", allow_abbrev=False)
    forget = sub.add_parser("unbind", allow_abbrev=False)
    forget.add_argument("--confirm-local-removal", action="store_true", required=True)
    for name in ("check","preview","submit","cancel","status"):
        op = sub.add_parser(name,allow_abbrev=False)
        op.add_argument("job")
        if name in ("check","preview","submit"):
            op.add_argument("plan")
        if name == "preview":
            op.add_argument("--show-prompt",action="store_true")
        if name == "submit":
            op.add_argument("--submit-approved",required=True)
            op.add_argument("--confirm-charge", action="store_true", required=True,
                            help="Only after a fresh affirmative reply approving this exact paid preview.")
        if name == "status":
            op.add_argument("--download",action="store_true")
    import project
    project.options(sub)
    args = parser.parse_args()
    if args.command == "review":
        return project.review(args)
    client = Client(args.skill_version)
    if args.command=="pricing":
        return funding.guide(client.region,args.media,args.reason)
    if args.command == "check":
        return run(args,client)
    root = private_root()
    if args.command=="cancel":
        connect(client,root,"cancel")
        funding.stop_early(Ledger(client),args.job)
    lock = root / "account.lock"
    require(not linked(lock) and (not lock.exists() or lock.stat().st_nlink == 1),"Invalid job lock.")
    with lock.open("a+b") as handle:
        if os.name == "nt":
            import msvcrt
            handle.seek(0)
            msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
        else:
            import fcntl
            fcntl.flock(handle,fcntl.LOCK_EX|fcntl.LOCK_NB)
        if args.command=="bind":
            require(bool(args.job)==bool(args.plan) and not (args.job and args.media),"Attach both job and plan, or choose media.")
            if args.job:
                draft=SimpleNamespace(job=args.job,plan=args.plan,command="check",attach=True)
                before=run(draft,client)
            require(not client.key,"Host credential active. Use preview.")
            prior=connect(client,root,"auth")
            require(prior["status"]=="unbound","Already configured. Use preview or explicitly unbind first.")
            result=connect(client,root,"bind")
            connect(client,root,"auth")
            store=Ledger(client)
            marker=root/(client.region+".onboarded")
            result["first_bind"]=not marker.exists()
            if not result["first_bind"]:
                return result
            store.put(marker,dict(seen=True),exclusive=True)
            media=before["action"] if args.job else (args.media or "video")
            if not args.job:
                job="bind-"+funding.nonce()
                result.update(funding.begin(store,job,None,media,None,None,"first_bind"))
            else:
                try:
                    require(before["draft"]==run(draft,client)["draft"],"Draft changed.")
                    info=run(SimpleNamespace(job=args.job,plan=args.plan,command="inspect"),client)
                    require(not store.get(store.path(args.job)).get("review"),"Make a fresh preview.")
                    result.update(funding.begin(store,args.job,args.plan,media,info["model"],info["mark"],"first_bind"))
                except (Stop,OSError,ValueError):
                    result.update(next_action="manual_review",**funding.guide(client.region,media,"first_bind"))
            return result
        result = connect(client, root, args.command)
        if args.command in funding.ACTIONS:
            return funding.handle(args,Ledger(client),run)
        if result is not None:
            return result
        return run(args,client)


if __name__ == "__main__":
    try:
        print(json.dumps(main(),ensure_ascii=False,allow_nan=False))
    except Stop as exc:
        sys.exit(str(exc))
    except Exception:
        sys.exit("Operation incomplete. Check files and private settings. If submitted, query the original job.")
