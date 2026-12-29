"""Local review of a single chargeable request. The host obtains consent in the chat."""
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import jobs


def asset_label(media_type, label, source):
    if "://" in source:
        uri = urlsplit(source)
        source = urlunsplit((uri.scheme, uri.netloc, uri.path, "", ""))
    return {"type": media_type, "id": label, "source": source}


def digest(value):
    encoded = json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def preview_path(state):
    return state.with_name(state.name + ".review.json")


def cancel(filename):
    state = Path(filename).resolve()
    if not state.parent.exists():
        return {"status": "no_pending_review", "generation_tasks": 0}
    path = preview_path(state)
    with jobs.state_lock(path):
        if state.exists():
            raise ValueError("已有提交记录，请用 collect 查询原单。")
        path.unlink(missing_ok=True)
    return {"status": "cancelled", "generation_tasks": 0}
