# -*- coding: utf-8 -*-
"""gates.py v2 —— 带 scope/evidence_ref 的 C1–C7 / D1–D8 门禁公证。

原则（白皮书 v1.3）：
  * 每个门禁项是 {status, scope, source, evidence_ref, ...}；
  * scope 必须满足该门禁的最低证据层级，L1 smoke 不能冒充 L2/L3 系统门；
  * PASS 必须指向存在的证据文件（可选 sha256 校验），缺证据降级 NOT_RUN；
  * D2/D4 独立评估，不 alias C5/C4；D8 必须外部审计 scope；
  * 缺项/未跑 = NOT_RUN，不伪造 PASS。
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parents[1]

ALLOWED_SCOPES: Dict[str, set] = {
    "C1": {"model_in_loop", "real_eval", "external"},
    "C2": {"model_in_loop_behavior", "real_eval", "external"},
    "C3": {"real_eval", "external"},
    "C4": {"real_eval", "external"},
    "C5": {"model_in_loop", "real_eval", "external"},
    "C6": {"model_in_loop_behavior", "real_eval", "external"},
    "C7": {"real_eval", "external"},
    "D2": {"model_in_loop", "real_eval", "external"},
    "D3": {"real_eval", "external"},
    "D4": {"real_eval", "external"},
    "D5": {"real_eval", "external"},
    "D6": {"real_eval", "external"},
    "D7": {"real_eval", "external"},
}

VALID_STATUS = {"PASS", "FAIL", "NOT_RUN", "UNVERIFIED"}
REQUIRED_ROUTES = {"cloud", "code_sandbox", "search", "no_tool"}


def _resolve_ref(ref: str, root: Path) -> Path:
    p = Path(str(ref))
    return p if p.is_absolute() else (root / p)


def _sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_evidence(m: Dict[str, Any], *, root: Optional[str | Path] = None) -> Tuple[bool, str]:
    ref = str(m.get("evidence_ref") or "").strip()
    if not ref:
        return False, "missing_evidence_ref"
    p = _resolve_ref(ref, Path(root) if root else ROOT)
    if not p.exists():
        return False, f"evidence_not_found:{ref}"
    want = str(m.get("evidence_sha256") or "").strip()
    if want and _sha256(p) != want:
        return False, "evidence_sha_mismatch"
    return True, ""


def _norm_metric(raw: Any, key: str, *, root: Path) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """返回 (结果项, 诊断项)。"""
    if not isinstance(raw, dict):
        return ({"status": "NOT_RUN", "scope": "", "source": "", "evidence_ref": "",
                 "reason": "metric_missing"}, {"key": key, "downgraded": False})
    m = dict(raw)
    status = str(m.get("status") or "NOT_RUN").upper()
    if status not in VALID_STATUS:
        status = "NOT_RUN"
    scope = str(m.get("scope") or "")
    reason = ""
    diag = {"key": key, "downgraded": False, "original_status": status,
            "original_scope": scope}
    # 1) scope 门槛：PASS 不能来自低于门槛的 evidence scope
    allowed = ALLOWED_SCOPES.get(key, set())
    if allowed and scope not in allowed and status == "PASS":
        status = "UNVERIFIED"
        reason = f"scope_insufficient:{scope or 'none'}->need:{','.join(sorted(allowed))}"
        diag.update(downgraded=True, downgrade_to=status, reason=reason)
    # 2) PASS 必须有证据文件
    if status == "PASS":
        ok, er = verify_evidence(m, root=root)
        if not ok:
            status = "NOT_RUN"
            reason = er
            diag.update(downgraded=True, downgrade_to=status, reason=reason)
    # 3) 关键门禁的硬数据校验（不信任手写 PASS）
    if status == "PASS":
        fail_reason = _validate_pass_data(key, m)
        if fail_reason:
            status = "FAIL"
            reason = fail_reason
            diag.update(downgraded=True, downgrade_to=status, reason=reason)
    out = {k: m.get(k) for k in ("scope", "source", "evidence_ref", "evidence_sha256") if k in m}
    out.update({k: v for k, v in m.items()
                if k not in ("status", "scope", "source", "evidence_ref", "evidence_sha256")})
    out["status"] = status
    if reason:
        out["reason"] = reason
    return out, diag


def _validate_pass_data(key: str, m: Dict[str, Any]) -> str:
    if key == "C1":
        if m.get("decision_source") != "model":
            return "c1_requires_decision_source_model"
        if m.get("same_trace") is False:
            return "c1_requires_same_trace"
    if key in ("C2", "C6"):
        if m.get("behavior_verified") is not True:
            return f"{key.lower()}_requires_behavior_verified_not_prompt_string"
    if key == "C3":
        ssd = m.get("seed_search_down")
        gain = m.get("b2_minus_seed_gain")
        rate = None
        if isinstance(ssd, (list, tuple)) and len(ssd) == 2 and ssd[1]:
            rate = float(ssd[0]) / float(ssd[1])
        if rate is None or rate < 5 / 6:
            return "c3_seed_search_down_below_5_of_6"
        if gain is None or float(gain) <= 0:
            return "c3_b2_minus_seed_gain_not_positive"
        if m.get("has_seed_usage") is not True:
            return "c3_requires_seed_used_before_after"
    if key == "C4":
        if float(m.get("negative_gain_bypass_rate", 0) or 0) < 1.0:
            return "c4_requires_real_negative_gain_bypass"
        if m.get("replay_equal") is not True:
            return "c4_requires_per_task_replay_equal"
        if m.get("external_judge") is not True:
            return "c4_requires_external_judge"
        if m.get("empty_code") not in (0, None):
            return "c4_empty_code_not_zero"
        if m.get("handwritten") is True:
            return "c4_manual_numbers_not_allowed"
    if key == "C5":
        cov = set(m.get("coverage") or [])
        if not REQUIRED_ROUTES.issubset(cov):
            return "c5_requires_all_four_routes"
        if float(m.get("route_exec_rate", 0) or 0) < 1.0:
            return "c5_route_exec_not_100pct"
    if key == "D2":
        cov = set(m.get("coverage") or [])
        if not REQUIRED_ROUTES.issubset(cov):
            return "d2_requires_independent_real_route_coverage"
        if float(m.get("route_exec_rate", 0) or 0) < 1.0:
            return "d2_route_exec_not_100pct"
    if key == "D4":
        if float(m.get("negative_gain_bypass_rate", 0) or 0) < 1.0:
            return "d4_requires_real_negative_gain_bypass"
        if m.get("replay_equal") is not True:
            return "d4_requires_per_task_replay_equal"
    if key == "D5":
        ece = m.get("ece")
        ch = m.get("cloud_hard_acc")
        if ece is None or float(ece) > 0.10:
            return "d5_ece_above_0.10"
        if ch is None or float(ch) < 0.80:
            return "d5_cloud_hard_below_0.80"
    if key == "D6":
        b1, b2 = m.get("b1"), m.get("b2")
        if b1 is None or b2 is None:
            return "d6_missing_b1_b2"
        cost = m.get("cost_ratio")
        gain_ok = float(b2) >= float(b1) + 0.03 or (
            float(b2) >= float(b1) and cost is not None and float(cost) < 1.0)
        if not gain_ok:
            return "d6_b2_not_noninferior_or_plus3pp"
        if m.get("safety_false_kill_rate") is None or float(m.get("safety_false_kill_rate")) > 0.03:
            return "d6_safety_false_kill_above_3pct"
    if key == "D7":
        if m.get("holdout_acc") is None or float(m.get("holdout_acc")) < 0.95:
            return "d7_holdout_below_95pct"
        if m.get("third_party_repro") is not True:
            return "d7_requires_third_party_repro"
    return ""


def evaluate_gates(metrics: Dict[str, Any], *, root: Optional[str | Path] = None,
                   evidence_manifest: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    root_p = Path(root) if root else ROOT
    m = dict(metrics or {})
    results: Dict[str, Dict[str, Any]] = {}
    diags: List[Dict[str, Any]] = []

    def pick(key: str) -> Any:
        if key in m:
            return m.get(key)
        low = key.lower()
        if low in m:
            return m.get(low)
        return None

    for key in ("C1", "C2", "C3", "C4", "C5", "C6", "C7"):
        raw = pick(key)
        if isinstance(raw, (bool, str)) and key in ("C1", "C2", "C6", "C7"):
            # 兼容旧写法：裸布尔只允许作为低层级证据，不能直接 PASS 系统门
            raw = {"status": "PASS" if raw is True else ("FAIL" if raw is False else "NOT_RUN"),
                   "scope": "smoke", "source": "legacy_bool"}
        res, diag = _norm_metric(raw, key, root=root_p)
        results[key] = res
        diags.append(diag)

    c = {k: results[k]["status"] for k in ("C1", "C2", "C3", "C4", "C5", "C6", "C7")}

    # D1 是 C1–C7 聚合，不单独信任自填
    if any(c[k] == "FAIL" for k in c):
        d1 = "FAIL"
    elif all(c[k] == "PASS" for k in c):
        d1 = "PASS"
    elif any(c[k] in ("NOT_RUN", "UNVERIFIED") for k in c):
        d1 = "UNVERIFIED" if not any(c[k] == "FAIL" for k in c) else "FAIL"
    else:
        d1 = "FAIL"
    results["D1"] = {"status": d1, "scope": "derived", "source": "C1-C7",
                     "evidence_ref": ""}

    for key in ("D2", "D3", "D4", "D5", "D6", "D7"):
        raw = pick(key)
        # 明确禁止别名：D2/D4 不读 C5/C4
        res, diag = _norm_metric(raw, key, root=root_p)
        results[key] = res
        diags.append(diag)

    # D8 独立外部审计，不接受自填 PASS
    raw_d8 = pick("D8")
    if isinstance(raw_d8, dict):
        res, diag = _norm_metric(raw_d8, "D8", root=root_p)
        if res.get("status") == "PASS":
            if res.get("scope") != "external_audit" or res.get("external_audit") is not True:
                res["status"] = "UNVERIFIED"
                res["reason"] = "d8_requires_independent_external_audit"
                diag.update(downgraded=True, downgrade_to="UNVERIFIED",
                            reason=res["reason"])
    else:
        res = {"status": "NOT_RUN", "scope": "", "source": "", "evidence_ref": "",
               "reason": "d8_not_run"}
        diag = {"key": "D8", "downgraded": False}
    results["D8"] = res
    diags.append(diag)

    d = {k: results[k]["status"] for k in ("D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8")}
    candidate = all(d[k] == "PASS" for k in d)
    manifest = evidence_manifest if isinstance(evidence_manifest, dict) else {}
    for key, r in results.items():
        if r.get("evidence_ref"):
            p = _resolve_ref(str(r["evidence_ref"]), root_p)
            manifest[key] = {
                "status": r.get("status"), "scope": r.get("scope", ""),
                "source": r.get("source", ""), "evidence_ref": str(r["evidence_ref"]),
                "exists": p.exists(),
                "sha256": _sha256(p) if p.exists() and p.is_file() else "",
                "command": r.get("command", ""),
            }
    return {
        "version": "gates-v2",
        "C": c, "D": d, "details": results,
        "diagnostics": diags,
        "evidence_manifest": manifest,
        "functional_life_candidate": bool(candidate),
        "verdict": ("功能数字生命候选（仅工程功能，需第三方复核；不宣称觉悟/ASI）" if candidate
                    else "未达功能数字生命门禁"),
        "rule": "L1 smoke 不能替代 L2/L3 系统证据；缺证据=NOT_RUN；D2/D4 独立不 alias；D8 需外部审计",
    }


def write_gate_artifacts(out_dir: str | Path, metrics: Dict[str, Any], *,
                         gates_name: str = "gates_v2.json",
                         manifest_name: str = "evidence_manifest.json",
                         root: Optional[str | Path] = None) -> Dict[str, Any]:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    manifest: Dict[str, Any] = {}
    res = evaluate_gates(metrics, root=root, evidence_manifest=manifest)
    (out / gates_name).write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")
    (out / manifest_name).write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return res