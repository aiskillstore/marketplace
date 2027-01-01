# -*- coding: utf-8 -*-
"""rollback.py —— 快照/回滚与负增益旁路（行为级回滚，不覆盖外部裁判）。"""
from __future__ import annotations

import base64
import hashlib
import json
import shutil
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from .audit import AuditLog


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


class RollbackManager:
    """对 data_dir 下的关键文件做快照；恢复前校验哈希，防止坏快照。"""

    DEFAULT_GLOBS = ("seed_store.jsonl", "self_state/*.json", "task_state/*.json",
                     "seed_usage.jsonl")

    def __init__(self, data_dir: str | Path, *, audit: Optional[AuditLog] = None) -> None:
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.ckpt_dir = self.data_dir / "checkpoints"
        self.ckpt_dir.mkdir(parents=True, exist_ok=True)
        self.audit = audit or AuditLog(self.data_dir / "audit.jsonl")

    def _files(self, patterns: Optional[List[str]] = None) -> List[Path]:
        pats = patterns or list(self.DEFAULT_GLOBS)
        files: List[Path] = []
        for pat in pats:
            files.extend(sorted(self.data_dir.glob(pat)))
        return [f for f in files if f.is_file()]

    def snapshot(self, name: str = "", *, patterns: Optional[List[str]] = None) -> Dict[str, Any]:
        cid = name or f"rb_{int(time.time() * 1000)}"
        path = self.ckpt_dir / f"{cid}.json"
        files = self._files(patterns)
        items = []
        for f in files:
            rel = str(f.relative_to(self.data_dir)).replace("\\", "/")
            raw = f.read_bytes()
            items.append({"rel": rel, "sha256": hashlib.sha256(raw).hexdigest(),
                          "content_b64": base64.b64encode(raw).decode("ascii")})
        snap = {"ts": time.time(), "name": path.stem, "data_dir": str(self.data_dir),
                "files": items}
        body = json.dumps(snap, ensure_ascii=False)
        snap["snapshot_sha256"] = hashlib.sha256(body.encode("utf-8")).hexdigest()
        path.write_text(json.dumps(snap, ensure_ascii=False, indent=2), encoding="utf-8")
        self.audit.append("rollback_snapshot", "", {"name": path.stem, "n_files": len(items),
                                                    "snapshot_sha256": snap["snapshot_sha256"]})
        return {"ok": True, "name": path.stem, "path": str(path), "n_files": len(items),
                "snapshot_sha256": snap["snapshot_sha256"]}

    def restore(self, name: str, *, verify: bool = True) -> Dict[str, Any]:
        path = self.ckpt_dir / f"{Path(name).stem}.json"
        if not path.exists():
            return {"ok": False, "reason": "snapshot_not_found"}
        try:
            snap = json.loads(path.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            return {"ok": False, "reason": "bad_snapshot_json"}
        if verify:
            body = json.dumps({k: v for k, v in snap.items() if k != "snapshot_sha256"},
                              ensure_ascii=False)
            if hashlib.sha256(body.encode("utf-8")).hexdigest() != snap.get("snapshot_sha256"):
                return {"ok": False, "reason": "snapshot_sha_mismatch"}
        restored = 0
        for item in snap.get("files") or []:
            rel = str(item.get("rel") or "")
            if not rel or ".." in Path(rel).parts:
                return {"ok": False, "reason": "unsafe_path"}
            content = base64.b64decode(str(item.get("content_b64") or "").encode("ascii"))
            if verify and hashlib.sha256(content).hexdigest() != item.get("sha256"):
                return {"ok": False, "reason": f"file_sha_mismatch:{rel}"}
            dest = self.data_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)
            restored += 1
        self.audit.append("rollback_restore", "", {"name": path.stem, "n_restored": restored})
        return {"ok": True, "name": path.stem, "n_restored": restored}


class NegativeGainGate:
    """负增益旁路：新臂不优于基线就保留基线，不把负增益写进生产。"""

    def __init__(self, *, min_gain: float = 0.0, audit: Optional[AuditLog] = None) -> None:
        self.min_gain = float(min_gain)
        self.audit = audit

    def decide(self, baseline: float, candidate: float, *,
               baseline_name: str = "B1", candidate_name: str = "B2",
               trace_id: str = "") -> Dict[str, Any]:
        diff = round(float(candidate) - float(baseline), 6)
        apply = diff >= self.min_gain
        rec = {"apply": apply, "bypass": not apply, "baseline": float(baseline),
               "candidate": float(candidate), "diff": diff,
               "baseline_name": baseline_name, "candidate_name": candidate_name,
               "rule": f"candidate >= baseline + {self.min_gain}"}
        if self.audit is not None:
            self.audit.append("negative_gain_gate", trace_id, rec)
        return rec