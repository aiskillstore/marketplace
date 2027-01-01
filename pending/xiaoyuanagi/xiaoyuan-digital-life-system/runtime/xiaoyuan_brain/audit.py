# -*- coding: utf-8 -*-
"""audit.py —— 数字生命审计哈希链（append-only，可回放/校验）。

只记录摘要与哈希，不存 API Key/密码；不替代外部裁判，只提供可审计证据。
"""
from __future__ import annotations

import hashlib
import json
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

GENESIS = "0" * 64


def _canon(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def sha256_obj(obj: Any) -> str:
    return hashlib.sha256(_canon(obj).encode("utf-8")).hexdigest()


class AuditLog:
    """data_dir/audit.jsonl：每条记录带 prev/sha256，任何改动都会断链。"""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self.path.touch()

    def _last(self) -> Dict[str, Any]:
        if not self.path.exists():
            return {}
        lines = [x for x in self.path.read_text(encoding="utf-8").splitlines() if x.strip()]
        if not lines:
            return {}
        try:
            return json.loads(lines[-1])
        except Exception:  # noqa: BLE001
            return {}

    def append(self, kind: str, trace_id: str = "", payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        prev = str(self._last().get("sha256") or GENESIS)
        rec = {"seq": int(self._last().get("seq") or 0) + 1, "ts": time.time(),
               "kind": str(kind), "trace_id": str(trace_id or ""),
               "payload": dict(payload or {}), "prev": prev}
        rec["sha256"] = sha256_obj(rec)
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return rec

    def read(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        if not self.path.exists():
            return out
        for line in self.path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                out.append(json.loads(line))
            except Exception:  # noqa: BLE001
                out.append({"_invalid": line[:80]})
        return out

    def verify(self) -> Dict[str, Any]:
        prev, n = GENESIS, 0
        for rec in self.read():
            n += 1
            if "_invalid" in rec:
                return {"ok": False, "reason": "invalid_json", "at": n}
            body = {k: v for k, v in rec.items() if k != "sha256"}
            if rec.get("prev") != prev:
                return {"ok": False, "reason": "prev_mismatch", "at": n}
            if rec.get("sha256") != sha256_obj(body):
                return {"ok": False, "reason": "sha_mismatch", "at": n}
            prev = str(rec.get("sha256"))
        return {"ok": True, "n": n, "head": prev}

    def replay(self, *, kind: str = "", trace_id: str = "") -> List[Dict[str, Any]]:
        rows = self.read()
        if kind:
            rows = [r for r in rows if r.get("kind") == kind]
        if trace_id:
            rows = [r for r in rows if r.get("trace_id") == trace_id]
        return rows