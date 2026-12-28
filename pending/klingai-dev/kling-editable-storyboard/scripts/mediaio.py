"""Local project validation, media references and task records."""
import base64
import hashlib
import json
import os
import tempfile
import re
from pathlib import Path
from urllib.parse import urlsplit

RATIOS = ("1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9")


def nonempty(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"请填写 {label}")
    return value.strip()


def aspect(value):
    if value not in RATIOS:
        raise ValueError("画幅不支持：" + str(value))
    return value


def entries(doc, field, kinds):
    nonempty(doc.get("title"), "title")
    rows = doc.get(field)
    if not isinstance(rows, list) or not rows:
        raise ValueError(field + " 必须至少包含一项")
    out = {}
    seen_ids = set()
    for item in rows:
        name = item["id"]
        if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,59}", name) or name.casefold() in seen_ids:
            raise ValueError("编号必须唯一且只用字母、数字、下划线、连字符")
        for kind in kinds:
            v = item.get(kind + "_take", 1)
            if type(v) is not int or v < 1:
                raise ValueError(name + " 的生成版本必须是正整数")
        seen_ids.add(name.casefold())
        out[name] = item
    return out


def https_url(value):
    u = urlsplit(value)
    if u.scheme != "https" or not u.hostname or u.username or u.password:
        raise ValueError("远程素材需要 HTTPS URL")
    return value


def image(root, ref):
    if urlsplit(ref).scheme:
        return https_url(ref)
    p = root / ref
    if p.suffix.lower() == ".webp" and 0 < p.stat().st_size <= 30 * 1024**2:
        import io
        try:
            from PIL import Image
        except ImportError as exc:
            raise ValueError("使用 WebP 首帧需要 Pillow，也可以直接指定已导出的 PNG。") from exc
        with Image.open(p) as source:
            png = io.BytesIO()
            source.save(png, format="PNG")
        if len(png.getbuffer()) > 30 * 1024**2:
            raise ValueError("转换后的 PNG 超过 30 MB，请先缩小参考图。")
        return base64.b64encode(png.getvalue()).decode("ascii")
    if p.suffix.lower() not in (".png", ".jpg", ".jpeg") or not 0 < p.stat().st_size <= 30 * 1024**2:
        raise ValueError("请使用 30 MB 内的本地商品或分镜参考图（PNG 或 JPEG）")
    return base64.b64encode(p.read_bytes()).decode("ascii")


def image_request(root, prompt, refs, ratio):
    if len(refs) > 10:
        raise ValueError("单张图最多使用 10 个参考")
    contents = [{"type": "prompt", "text": prompt}]
    for role, ref in refs:
        contents.append({"type": "refer_image", "id": role, "url": image(root, ref)})
    return {"contents": contents, "settings": {"result_type": "single", "n": 1, "resolution": "2k", "aspect_ratio": aspect(ratio)}}


def state_path(root, item, kind, take=None):
    v = item.get(kind + "_take", 1) if take is None else take
    if type(v) is not int or v < 1:
        raise ValueError("生成版本必须是正整数")
    return root / "jobs" / item["id"] / f"{kind}-v{v}.json"


def record(root, item, kind):
    path = state_path(root, item, kind)
    if not path.exists():
        return {"status": "planned"}
    state = json.loads(path.read_text(encoding="utf-8"))
    file = state.get("artifact")
    if file and not (root / file).is_file():
        state.pop("artifact")
        state["status"] = "download_needed"
    return state


def request_fingerprint(body):
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()


def current(root, item, kind, build):
    state = record(root, item, kind)
    if not state.get("fingerprint"):
        return state
    try:
        same = state["fingerprint"] == request_fingerprint(build())
    except (ValueError, OSError):
        same = False
    if not same:
        return {"status": "stale", "previous_task_id": state.get("task_id")}
    return state


def write_json(path, data):
    with tempfile.NamedTemporaryFile("w", dir=path.parent, encoding="utf-8", delete=False) as f:
        tmp = Path(f.name)
        try:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.flush()
            os.fsync(f.fileno())
            f.close()
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
