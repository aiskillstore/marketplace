# Modified 2026-12-16: select the reviewed video model using scoped permission evidence.
# 2026-12-15: P0 security update.
# Modified 2026-12-15: Kling 4.5 Preview integration and draft workflow.
"""Local receipts and recovery of chargeable Kling generation requests."""
import hashlib
import json
import os
import tempfile
import re
import stat
import safe_log
import vault
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlencode


@contextmanager
def state_lock(path):
    # Keep one stable inode per receipt. The OS releases the lock if the process exits.
    f = path.with_name(path.name + '.lock')
    if f.is_symlink():
        raise ValueError('拒绝链接锁文件。')
    fd = os.open(f, os.O_CREAT | os.O_RDWR | getattr(os,'O_NOFOLLOW',0),0o600)
    with os.fdopen(fd,'r+b') as lock:
        meta=os.fstat(fd)
        if not stat.S_ISREG(meta.st_mode) or meta.st_nlink!=1 or (os.name!='nt' and meta.st_uid!=os.getuid()):
            raise ValueError('拒绝异常锁文件。')
        lock.seek(0,2)
        if not lock.tell():
            lock.write(b"1")
            lock.flush()
        lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except (BlockingIOError, PermissionError) as exc:
            raise ValueError("原 state 正在处理，请稍后用原记录查询") from exc
        yield


def save(path, state, *, create=False):
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".kling-state-", delete=False) as out:
        tmp = Path(out.name)
        try:
            out.write(json.dumps(state, ensure_ascii=False).encode("utf-8"))
            out.flush()
            os.fsync(out.fileno())
            out.close()
            if create:
                os.link(tmp, path)
            else:
                os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
    if os.name!='nt':
        d=os.open(path.parent,os.O_RDONLY)
        try:
            os.fsync(d)
        finally:
            os.close(d)


def query_external(api, state, key):
    external = state["external_task_id"]
    rows = api(state["region"], "/tasks?" + urlencode({"external_task_ids": external}), key)
    if not isinstance(rows, list):
        raise ValueError("外部任务号查询返回的格式异常，请稍后再查原记录")
    if not rows:
        return None
    if len(rows) == 1 and rows[0].get("id"):
        identifier = rows[0].get("external_id") or rows[0].get("external_task_id")
        if identifier and str(identifier) == external:
            return rows[0]
    raise ValueError("查询结果未能验证外部任务号；请核对原单，确认系统任务号后可用 collect --task-id")


def key_hash(key):
    return hashlib.sha256(key.encode()).hexdigest()


def checked_path(filename):
    p = Path(filename).absolute()
    if p.is_symlink() or p.name.endswith(('.lock','.review.json')) or p.name in ('.credentials','identity.json','kling.env'):
        raise ValueError('请使用独立、非链接的任务记录。')
    dest = p.resolve()
    if vault.root().resolve() in dest.parents:
        raise ValueError('请在项目内保存记录，不要写入授权目录。')
    return dest


def guard_file(state):
    tag = state.get('guard','')
    if not re.fullmatch(r'[0-9a-f]{64}',tag):
        raise ValueError('任务保护记录不合法。')
    return vault.private_dir(vault.private()/'inflight')/(tag+'.json')


def release(state):
    # Only a verified original receipt may release the pending-operation gate.
    if not state.get('guard') or not state.get('task_id'):
        return
    p=guard_file(state)
    with state_lock(p):
        if p.is_symlink():
            raise ValueError('任务保护文件异常。')
        if p.exists():
            saved=json.loads(p.read_text(encoding='utf-8'))
            if saved.get('external')==state['external_task_id']:
                p.unlink()


def assign_task(path,state,row):
    ext = row.get('external_id') or row.get('external_task_id')
    if ext and state.get('external_task_id') and str(ext)!=state['external_task_id']:
        raise ValueError('返回的编号与原请求不符。')
    status=row.get('status') or 'submitted'
    if status not in ('submitted','processing','succeeded','failed'):
        status='submitted'
    state.update(task_id=safe_log.identifier(row['id']),status=status)
    save(path,state)
    release(state)
    return state


import trial_pricing


def submit_once(api,route,key,body,args,region,*,identity=None):
    import model_access
    import preview45
    track = identity is not None and region == "cn" and route == preview45.ROUTES.get(args.action)
    path=checked_path(args.state)
    fingerprint=key_hash(json.dumps(body,sort_keys=True,separators=(',',':')))
    cred=key_hash(key)
    gate=key_hash(json.dumps([region,cred,route,fingerprint]))
    with state_lock(path):
        if path.exists():
            raise FileExistsError()
        state=dict(region=region,action=args.action,status='submission_unknown',guard=gate,
                   created_ms=time.time_ns()//1_000_000,external_task_id=uuid.uuid4().hex,
                   payload_sha256=fingerprint,credential_sha256=cred,route=route,model=route.rsplit('/',1)[1])
        if args.action!='tts':
            state['settings']=dict(body['settings'])
        if 'draft_id' in body:
            state.update(source_draft_id=body['draft_id'],source_task_id=args.source_receipt['task_id'])
        pending=guard_file(state)
        with state_lock(pending):
            if pending.exists() or pending.is_symlink():
                raise ValueError('同一请求有待核对的原单，请用原记录 collect；禁止换文件名重发。')
            import once_gate
            once_gate.commit(path, region, key, route)
            save(path,state,create=True)
            save(pending,dict(external=state['external_task_id'],created_ms=state['created_ms']),create=True)
        # No automatic retry, even when the server returns malformed data or times out.
        if args.action!='tts':
            import purchase
            purchase.capture(args,path,state,key)
            body.setdefault('options',{})['external_task_id']=state['external_task_id']
        try:
            row=api(region,route,key,body)
            if not isinstance(row,dict):
                raise ValueError()
            if args.action=='tts':
                return finish_audio(path,state,row)
            if not row.get('id'):
                raise ValueError()
            receipt = assign_task(path,state,row)
            if (track and row.get("status") in ("submitted", "processing", "succeeded")
                    and type(row["id"]) in (str, int)):
                model_access.remember(identity, region, args.action, "granted")
            return receipt
        except model_access.ResourceDenied:
            # A mode-only rejection cannot establish that the basic model is denied.
            if track and body.get("settings", {}).get("prompt_mode") != "precision":
                model_access.remember(identity, region, args.action, "denied")
            raise ValueError("接口拒绝了此项 4.5 请求（1103）。请核对权限和原单，未切换模型或重提。") from None
        except trial_pricing.BillingNotice as exc:
            state.update(status="rejected", billing_reason=exc.info["billing_reason"])
            save(path, state)
            purchase.notice(path,state,exc)
            if exc.info.get("billing_reason") in ("1102","balance") and not state.get("task_id"):
                # Explicit rejection without a task. Never release a different request's guard.
                with state_lock(pending):
                    if (not pending.is_symlink() and pending.is_file()
                            and json.loads(pending.read_text())["external"]==state["external_task_id"]):
                        pending.unlink()
            raise
        except Exception:
            if args.action=='tts':
                raise ValueError('提交或音频取回结果待核对，请用 collect 查看原单并在原区域控制台核实。禁止重提。') from None
            raise ValueError('提交结果待核对，请使用 collect 查询原单，勿重提。') from None


def finish_audio(path,state,row):
    from download import fetch_output
    from urllib.parse import urlsplit
    task=row.get('task_id') or row.get('id')
    if not task:
        raise ValueError()
    status=row.get('task_status') or row.get('status')
    if status not in ('submitted','processing','succeed','succeeded','failed'):
        raise ValueError()
    state.update(task_id=safe_log.identifier(task),status=status)
    save(path,state)
    # TTS returns a signed URL synchronously; store a private media file, never the URL.
    if status in ('succeed','succeeded'):
        audio=row['task_result']['audios'][0]
        url=audio['url']
        uri=urlsplit(url)
        if uri.scheme!='https' or not uri.hostname or uri.username or uri.password:
            raise ValueError()
        dest=path.with_name(path.name+'.audio')
        if dest.exists() or dest.is_symlink():
            raise FileExistsError()
        fetch_output(url,dest)
        if audio.get('id'):
            state['audio_id']=safe_log.identifier(audio['id'])
        if audio.get('duration') is not None:
            state['reported_seconds']=safe_log.number(audio['duration'])
        state['audio_saved']=True
        save(path,state)
    if status in ('succeed','succeeded','failed'):
        release(state)
    return {k:state[k] for k in ('task_id','action','status')}


def reconcile(filename,external):
    # Manual recovery when no automated lookup exists. This operation never submits or re-arms an approval.
    import account
    path=checked_path(filename)
    with state_lock(path):
        state=json.loads(path.read_text(encoding='utf-8'))
        key,_=account.key_and_source()
        if (not key or key_hash(key)!=state.get('credential_sha256') or account.region()!=state.get('region')
                or not external or external!=state.get('external_task_id') or not state.get('guard')):
            raise ValueError('账号、区域或本地追踪号不符。')
        pending=guard_file(state)
        with state_lock(pending):
            if not pending.is_file() or pending.is_symlink() or json.loads(pending.read_text())['external']!=external:
                raise ValueError('未找到匹配的待核对记录。')
            state['manually_checked']=True
            save(path,state)
            pending.unlink()
        return dict(status='reconciled',generation_tasks=0)


def recover(api, path, key, task_id):
    with state_lock(path):
        state = json.loads(path.read_text(encoding="utf-8"))
        import account
        if state['region']!=account.region() or state.get('credential_sha256') not in (None,key_hash(key)):
            raise ValueError('账号或区域不符。')
        if state.get("task_id"):
            if task_id and str(state["task_id"]) != task_id:
                raise ValueError("该记录已对应其他任务")
            return state
        if task_id:
            rows = api(state["region"], "/tasks?" + urlencode({"task_ids": task_id}), key)
            row = next((item for item in rows if str(item.get("id")) == task_id), None)
            external = (row or {}).get("external_id") or (row or {}).get("external_task_id")
            if row and state.get('external_task_id') and not external:
                raise ValueError('返回结果未回显原外部编号，不能确认归属。')
            if external and state.get("external_task_id") and str(external) != state["external_task_id"]:
                raise ValueError("指定任务号与原外部任务号不符")
        elif state.get("external_task_id"):
            row = query_external(api, state, key)
        else:
            raise ValueError("请在可灵控制台核实本次任务后，用 collect --task-id 登记")
        if row:
            expected = "image" if state["action"] == "image" else "video"
            kind = row.get("product_type")
            output_types = {o.get("type") for o in row.get("outputs", [])} & {"image", "video"}
            if ((kind in ("image", "video") and kind != expected)
                or (row.get("status") == "succeeded" and output_types and expected not in output_types)):
                raise ValueError("候选任务的媒体类型与原记录不符，请继续核对原单")
            assign_task(path, state, row)
        return state
