# -*- coding: utf-8 -*-
"""小袁asi数字生命 统一入口（一个文件夹=一个整体，v3.1）。

用法：
  python run_digital_life.py preflight
  python run_digital_life.py status
  python run_digital_life.py status --json
  python run_digital_life.py repair-eval --data data/local_repair/repair_dev_v15.jsonl --adapter models/integrated_adapter_v6_repair --out experiments/out/v15/repair_dev_v6.json
  python run_digital_life.py cross-session
  python run_digital_life.py route-matrix --suite standard
  python run_digital_life.py smoke
  python run_digital_life.py pytest
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DEFAULT_BACKEND = Path(r"C:\Users\a\DoubaoWork\chats\2026-11-03\new-chat\config\backend.local.json")


def run(cmd):
    env = dict(os.environ)
    env["CUDA_VISIBLE_DEVICES"] = "0"
    env["PYTHONIOENCODING"] = "utf-8"
    print("[run]", " ".join(str(c) for c in cmd), flush=True)
    return subprocess.call([sys.executable] + [str(c) for c in cmd], cwd=str(ROOT), env=env)


def _sha(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


def _base_model_path() -> str:
    p = ROOT / "models" / "BASE_MODEL_PATH.txt"
    if not p.exists():
        return ""
    for line in p.read_text(encoding="utf-8", errors="ignore").splitlines():
        s = line.strip()
        if s and not s.startswith(("（", "#")):
            return s
    return ""


def _backend_path() -> Path | None:
    envp = os.environ.get("XIAOYUAN_BACKEND_CONFIG", "").strip()
    cands = []
    if envp:
        cands.append(Path(envp))
    cands.append(ROOT / "config" / "backend.local.json")
    cands.append(DEFAULT_BACKEND)
    for p in cands:
        if p.exists():
            return p
    return None


def _selected_model():
    p = ROOT / "models" / "selected_adapter.json"
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return None


def _resolve_ev_ref(ref):
    """证据路径解析：先看记录里的绝对路径；若不存在（换机/仅本包）再按 experiments/out 之后的相对尾路径在包内找。"""
    if not ref:
        return False, ref
    try:
        if Path(ref).exists():
            return True, ref
    except Exception:
        pass
    s = str(ref).replace("\\", "/")
    marker = "experiments/out/"
    if marker in s:
        tail = s.split(marker, 1)[1]
        loc = ROOT / "experiments" / "out" / tail
        if loc.exists():
            return True, str(loc)
    return False, ref


def _status_obj():
    # v4.0 封装：必须读 v4.0 干净门禁（gates_v40_current.json，或更新的 gates_v60+），不再优先读 v31 旧门禁。
    gp = ROOT / "experiments" / "out" / "v40" / "p6" / "gates_v40_current.json"
    if not gp.exists():
        for cand in sorted((ROOT / "experiments" / "out").glob("v6*/gates_*.json")):
            gp = cand
    if not gp.exists():
        gp = ROOT / "experiments" / "out" / "v31" / "gates_v31.json"
    if not gp.exists():
        return {"error": "gates_missing", "looked": [str(gp)]}
    d = json.loads(gp.read_text(encoding="utf-8"))
    sel = _selected_model()
    og = d.get("official_evaluate_gates") if isinstance(d.get("official_evaluate_gates"), dict) else None
    if og and (og.get("C") or og.get("D")):
        # v4.0 结构：official_evaluate_gates.C/D + details(evidence_ref/evidence_sha256) + G_in/G_out
        details = og.get("details") or {}
        ev = {}
        for k, v in details.items():
            if not isinstance(v, dict):
                continue
            ok, resolved = _resolve_ev_ref(v.get("evidence_ref"))
            ev[k] = {"sha256": v.get("evidence_sha256"), "exists": ok, "ref": resolved}
        g_in = d.get("G_in") or {}
        g_out = d.get("G_out") or {}
        c_map = og.get("C") or {}
        d_map = og.get("D") or {}
        failed = [k for k, v in list(c_map.items()) + list(d_map.items()) if v not in ("PASS",)]
        obj = {
            "version": d.get("version"), "gates_file": str(gp.relative_to(ROOT)).replace("\\", "/"),
            "at": d.get("at") or d.get("last_refreshed_at"),
            "C": c_map, "D": d_map,
            "G_in": bool(g_in.get("passed")) if "passed" in g_in else None,
            "G_out": bool(g_out.get("passed")) if "passed" in g_out else None,
            "G_in_statuses": g_in.get("official_details_status") or g_in.get("items_passed"),
            "G_out_statuses": g_out.get("official_details_status") or g_out.get("items_passed"),
            "failed_items": failed,
            "functional_life_candidate": bool(d.get("functional_life_candidate")),
            "evidence_sha256": ev,
            "selected_model": {k: (sel or {}).get(k) for k in ("adapter_name", "adapter_dir", "adapter_path",
                                                                "ollama_model", "chosen", "all_gates_pass")} if sel else None,
            "rule": og.get("rule") or d.get("rule"), "note": d.get("note"),
        }
        missing = [k for k, v in ev.items() if v.get("exists") is False]
        obj["evidence_missing_on_disk"] = missing
        return obj
    man = d.get("evidence_manifest") or {}
    ev = {k: {"sha256": v.get("sha256"), "exists": v.get("exists"), "ref": v.get("evidence_ref")}
          for k, v in man.items()}
    g_in = d.get("G_in") or {}
    g_out = d.get("G_out") or {}
    return {
        "version": d.get("version"), "gates_file": str(gp.relative_to(ROOT)).replace("\\", "/"),
        "at": d.get("at"),
        "C": d.get("C"), "D": d.get("D"),
        "G_in": bool(g_in.get("passed")) if "passed" in g_in else None,
        "G_out": bool(g_out.get("passed")) if "passed" in g_out else None,
        "G_in_statuses": g_in.get("statuses"), "G_out_statuses": g_out.get("statuses"),
        "failed_items": [k for k, v in list((d.get("C") or {}).items()) + list((d.get("D") or {}).items()) if v != "PASS"],
        "functional_life_candidate": bool(d.get("functional_life_candidate")),
        "evidence_sha256": ev,
        "selected_model": {k: (sel or {}).get(k) for k in ("adapter_name", "adapter_dir", "adapter_path",
                                                            "ollama_model", "chosen", "all_gates_pass")} if sel else None,
        "rule": d.get("rule"), "note": d.get("note"),
    }


def cmd_status(as_json: bool) -> int:
    obj = _status_obj()
    if as_json:
        print(json.dumps(obj, ensure_ascii=False, indent=2))
        return 0
    if obj.get("error"):
        print("[STATUS FAIL]", json.dumps(obj, ensure_ascii=False))
        return 1
    print(f"GATES {obj.get('version')} at {obj.get('at')} ({obj.get('gates_file')})")
    mf = ROOT / "PACKAGE_MANIFEST.json"
    if mf.exists():
        try:
            print(f"PACKAGE version={(json.loads(mf.read_text(encoding='utf-8')).get('version'))}")
        except Exception:
            pass
    sm = obj.get("selected_model") or {}
    if sm:
        print(f"SELECTED_MODEL adapter={sm.get('adapter_name')} ollama={sm.get('ollama_model')} chosen={sm.get('chosen')} all_gates_pass={sm.get('all_gates_pass')}")
        print(f"SELECTED_MODEL adapter_path={sm.get('adapter_path')}")
    print("C1-C7:", " ".join(f"{k}={v}" for k, v in (obj.get("C") or {}).items()))
    print("D1-D8:", " ".join(f"{k}={v}" for k, v in (obj.get("D") or {}).items()))
    print(f"G_in passed={obj.get('G_in')}  G_out passed={obj.get('G_out')}  functional_life_candidate={obj.get('functional_life_candidate')}")
    print("FAILED_OR_PENDING:", ",".join(obj.get("failed_items") or []) or "none")
    if obj.get("evidence_missing_on_disk"):
        print("EVIDENCE_MISSING_ON_DISK:", ",".join(obj["evidence_missing_on_disk"]))
    print("evidence_sha256:")
    for k, v in (obj.get("evidence_sha256") or {}).items():
        print(f"  {k}: sha256={v.get('sha256')} exists={v.get('exists')} ref={v.get('ref')}")
    return 0


def cmd_preflight(as_json: bool = False) -> int:
    os.environ["CUDA_VISIBLE_DEVICES"] = "0"  # 本机默认环境可能把 CUDA 隐藏为 -1；预检显式打开 0 号卡
    rows, issues = [], []
    base = _base_model_path()
    bp = Path(base) if base else None
    base_ok = bool(bp and bp.exists() and bp.is_dir())
    rows.append({"check": "base_model", "ok": base_ok, "path": base,
                 "detail": "exists" if base_ok else "底座目录不存在或 BASE_MODEL_PATH.txt 缺失"})
    if not base_ok:
        issues.append(f"base_model missing: {base or '(BASE_MODEL_PATH.txt empty)'}")
    # adapter sha
    exp_p = ROOT / "models" / "adapter_sha_expected.json"
    if not exp_p.exists():
        rows.append({"check": "adapter_sha", "ok": False, "detail": "models/adapter_sha_expected.json missing"})
        issues.append("adapter_sha expected manifest missing")
    else:
        exp = json.loads(exp_p.read_text(encoding="utf-8"))
        for name, want in exp.items():
            p = ROOT / "models" / name / "adapter_model.safetensors"
            if not p.exists():
                rows.append({"check": f"adapter_sha:{name}", "ok": False, "detail": "adapter_model.safetensors missing"})
                issues.append(f"adapter missing: {name}")
                continue
            got = _sha(p)
            ok = (got == want)
            rows.append({"check": f"adapter_sha:{name}", "ok": ok, "sha256": got, "expected": want})
            if not ok:
                issues.append(f"adapter sha mismatch: {name} got={got} expected={want}")
    # CUDA
    try:
        import torch  # type: ignore
        ok = bool(torch.cuda.is_available())
        name = torch.cuda.get_device_name(0) if ok else ""
        rows.append({"check": "cuda", "ok": ok, "detail": name or "torch.cuda.is_available()=False"})
        if not ok:
            issues.append("cuda unavailable: torch.cuda.is_available()=False")
    except Exception as e:
        rows.append({"check": "cuda", "ok": False, "detail": f"import torch failed: {e}"})
        issues.append(f"cuda check failed: {e}")
    # key
    bpath = _backend_path()
    key_ok = False
    key_detail = "backend.local.json not found"
    if bpath:
        try:
            cfg = json.loads(bpath.read_text(encoding="utf-8"))
            key = str(cfg.get("api_key") or "").strip()
            key_ok = bool(key and key != "YOUR_API_KEY_HERE")
            key_detail = f"present (len={len(key)}, base_url={cfg.get('base_url')}, model={cfg.get('model')})" if key_ok else "api_key empty/placeholder"
        except Exception as e:
            key_detail = f"parse error: {e}"
        rows.append({"check": "backend_key", "ok": key_ok, "path": str(bpath), "detail": key_detail})
    else:
        rows.append({"check": "backend_key", "ok": False, "detail": key_detail})
    if not key_ok:
        issues.append(f"backend key unavailable: {key_detail} (path={bpath})")
    # pytest
    has_pytest = importlib.util.find_spec("pytest") is not None
    rows.append({"check": "pytest", "ok": has_pytest, "detail": "installed" if has_pytest else "pytest not installed"})
    if not has_pytest:
        issues.append("pytest not installed")
    if as_json:
        print(json.dumps({"ok": not issues, "checks": rows, "issues": issues}, ensure_ascii=False, indent=2))
        return 0 if not issues else 1
    for r in rows:
        print(("[OK]  " if r["ok"] else "[FAIL]") + f" {r['check']}: " + json.dumps({k: v for k, v in r.items() if k not in ('check', 'ok')}, ensure_ascii=False))
    if issues:
        for s in issues:
            print("[PREFLIGHT FAIL]", s)
        return 1
    print("[PREFLIGHT OK] 底座存在、adapter sha 一致、CUDA 可用、外脑 key 有效、pytest 可用")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("action", choices=["status", "preflight", "repair-eval", "cross-session", "route-matrix", "smoke", "pytest"])
    ap.add_argument("rest", nargs=argparse.REMAINDER)
    a = ap.parse_args()
    if a.action == "status":
        return cmd_status("--json" in a.rest)
    if a.action == "preflight":
        return cmd_preflight("--json" in a.rest)
    if a.action == "repair-eval":
        return run(["experiments/repair_eval_v15.py"] + a.rest)
    if a.action == "cross-session":
        return run(["experiments/v15_cross_session.py", "--phase", "all"] + a.rest)
    if a.action == "route-matrix":
        return run(["experiments/v22_route_matrix.py", "--suite", "standard"] + a.rest)
    if a.action == "smoke":
        return run(["experiments/digital_life_real_smoke.py", "--adapter", "models/integrated_adapter_v5_qwen3"] + a.rest)
    if a.action == "pytest":
        return run(["-m", "pytest", "tests", "-q"] + a.rest)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
