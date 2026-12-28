"""Local receipts and recovery of chargeable Kling generation requests."""
import hashlib
import json
import os
import tempfile
import time
import uuid
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import quote, urlencode

V3 = "kling-v3"
V4 = "kling-4.0"
ROUTES = {V3: "/v1/images/generations", V4: "/image-generation/kling-4.0"}


def query_task(api, state, key, task_id):
    model = state.get("model", V4)
    if model == V3:
        row = api(state["region"], ROUTES[V3] + "/" + quote(str(task_id), safe=""), key)
        if str(row.get("task_id")) != str(task_id):
            raise ValueError("返回的任务号与原记录不符")
        images = (row.get("task_result") or {}).get("images", [])
        return {"id": row["task_id"], "status": row["task_status"],
                "message": row.get("task_status_msg"), "outputs": [
                    {"type": "image", "url": image.get("url")} for image in images]}
    if model != V4:
        raise ValueError("任务记录中的图片模型无效")
    rows = api(state["region"], "/tasks?" + urlencode({"task_ids": task_id}), key)
    return next((item for item in rows if str(item.get("id")) == str(task_id)), None)



@contextmanager
def state_lock(path):
    # Keep one stable inode per receipt. The OS releases the lock if the process exits.
    with path.with_name(path.name + ".lock").open("a+b") as lock:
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


def assign_task(path, state, row):
    state.update(task_id=str(row["id"]), status=row.get("status") or "submitted")
    save(path, state)
    return state


def submit_once(api, route, key, body, args, region):
    path = Path(args.state)
    path.parent.mkdir(parents=True, exist_ok=True)
    fingerprint = hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()
    account = hashlib.sha256(key.encode()).hexdigest()
    with state_lock(path):
        if path.exists():
            raise FileExistsError(path)
        state = {"region": region, "action": args.action, "status": "submission_unknown",
                 "model": args.model, "created_ms": time.time_ns() // 1_000_000,
                 "payload_sha256": fingerprint, "credential_sha256": account}
        if args.model == V4:
            state["external_task_id"] = uuid.uuid4().hex
            body.setdefault("options", {})["external_task_id"] = state["external_task_id"]
        save(path, state, create=True)
        try:
            row = api(region, route, key, body)
            if args.model == V3 and isinstance(row, dict):
                row = {"id": row.get("task_id"), "status": row.get("task_status")}
            if not isinstance(row, dict) or not row.get("id"):
                raise ValueError("未返回任务号")
        except Exception as exc:
            # Preserve the receipt even if the connection failed after the server accepted the POST.
            raise ValueError(f"提交结果待核对（{exc}）；请先用 collect --state {path} 查询原单") from exc
        return assign_task(path, state, row)


def recover(api, path, key, task_id):
    with state_lock(path):
        state = json.loads(path.read_text(encoding="utf-8"))
        if state.get("task_id"):
            if task_id and str(state["task_id"]) != task_id:
                raise ValueError("该记录已对应其他任务")
            return state
        if task_id:
            row = query_task(api, state, key, task_id)
            external = (row or {}).get("external_id") or (row or {}).get("external_task_id")
            if (row and not external and state.get("credential_sha256")
                and state["credential_sha256"] != hashlib.sha256(key.encode()).hexdigest()):
                raise ValueError("当前凭证已变且候选未回显外部编号，无法确认其归属")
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
