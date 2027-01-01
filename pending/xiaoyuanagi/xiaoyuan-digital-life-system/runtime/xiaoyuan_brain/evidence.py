# -*- coding: utf-8 -*-
"""evidence.py —— v7.0 Evidence-First Runtime 根对象：EvidenceRecord / Claim / EvidenceLedger。

一个证据账本 + 三态判定 + 一个心流：
  每个答案必须是一个 Claim：claim_id / task_id / answer / support_state(SUPPORTED|CONTRADICTED|UNKNOWN)
  / answer_confidence / route_confidence / evidence[EvidenceRecord] / verifier / conflict_count / empty
  / abstain / route / seed_ids / trace_id。

EvidenceRecord 字段（白皮书 §2.1）：
  kind: retrieval | sandbox | validator | constraint | consensus | external_judge
  ref:  URL | stdout | rule_id | constraint_id | trace_id
  quote: 原文/命令/输入
  verifier: 独立裁判/工具/规则
  result: support | contradict | unknown
  ts, sha256

三态与置信规则（v7.0 预注册，确定性、不由模型自评）：
  1. 空答/占位/冲突未核对 → UNKNOWN，answer="不知道：当前没有可靠答案"，answer_confidence=0.0，abstain=True；
  2. 证据为空 → UNKNOWN，conf=0.0，abstain=True（reason=no_evidence）；
  3. 存在 contradict 且未裁决（无 external 裁决通过）→ CONTRADICTED，仍矛盾 → UNKNOWN/停（不猜）；
  4. 仅 support 且无 contradict → SUPPORTED；answer_confidence 由证据覆盖/验证类型加权规则计算：
        base 0.50
        + external_judge/sandbox support: 0.15（每个不同 ref，最多计 2 个）
        + validator/constraint support: 0.10（每个不同 ref，最多计 3 个）
        + consensus/retrieval support: 0.06（每个不同 ref，最多计 2 个）
        cap 0.95；存在 unknown 证据时再 -0.05（不低于 0.10）。
  5. route_confidence 与 answer_confidence 分开保存，互不覆盖。
  6. 每条 Claim 入账带 seq/prev/sha256 哈希链；verify() 可定位被篡改的 seq 与 claim_id；
     snapshot()/restore() 支持回滚到账本某个前缀；replay() 可回放某 trace_id/claim_id 的全部记录。

纯本地 JSONL，无网络；可单测，不调模型。
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional

SUPPORT_STATES = ("SUPPORTED", "CONTRADICTED", "UNKNOWN")
EVIDENCE_KINDS = ("retrieval", "sandbox", "validator", "constraint", "consensus", "external_judge")
RESULTS = ("support", "contradict", "unknown")
ABSTAIN_TEXT = "不知道：当前没有可靠答案"
GENESIS = "0" * 64


def _canon(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def sha256_text(text: Any) -> str:
    return hashlib.sha256(str(text).encode("utf-8")).hexdigest()


def sha256_obj(obj: Any) -> str:
    return hashlib.sha256(_canon(obj).encode("utf-8")).hexdigest()


def make_record(kind: str, ref: str, *, quote: Any = "", verifier: str = "",
                result: str = "unknown", ts: Optional[float] = None,
                extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """构造一条 EvidenceRecord；result 只取 support/contradict/unknown；带 sha256。"""
    k = str(kind)
    r = str(result)
    if k not in EVIDENCE_KINDS:
        raise ValueError(f"unknown evidence kind: {k}")
    if r not in RESULTS:
        raise ValueError(f"unknown evidence result: {r}")
    rec: Dict[str, Any] = {"kind": k, "ref": str(ref), "quote": str(quote)[:400],
                           "verifier": str(verifier or k), "result": r,
                           "ts": float(ts if ts is not None else time.time())}
    if extra:
        rec.update(extra)
    rec["sha256"] = sha256_obj({x: v for x, v in rec.items() if x != "sha256"})
    return rec


def normalize_evidence(records: Optional[Iterable[Any]]) -> List[Dict[str, Any]]:
    """校验/规范化证据列表：丢弃非法项，缺 sha256 时补算（不信任外部给的假 sha）。"""
    out: List[Dict[str, Any]] = []
    for rec in records or []:
        if isinstance(rec, dict) and rec.get("kind") in EVIDENCE_KINDS and rec.get("result") in RESULTS:
            r = dict(rec)
            body = {k: v for k, v in r.items() if k != "sha256"}
            r["sha256"] = sha256_obj(body)
            r.setdefault("ref", "")
            r.setdefault("quote", "")
            r.setdefault("verifier", r.get("kind"))
            r.setdefault("ts", time.time())
            out.append(r)
    return out


def summarize_evidence(evidence: Optional[Iterable[Dict[str, Any]]]) -> Dict[str, Any]:
    by_kind: Dict[str, int] = {}
    by_result: Dict[str, int] = {}
    support_refs: List[str] = []
    contradict_refs: List[str] = []
    for r in normalize_evidence(evidence):
        by_kind[r["kind"]] = by_kind.get(r["kind"], 0) + 1
        by_result[r["result"]] = by_result.get(r["result"], 0) + 1
        if r["result"] == "support":
            support_refs.append(f"{r['kind']}:{r['ref']}")
        elif r["result"] == "contradict":
            contradict_refs.append(f"{r['kind']}:{r['ref']}")
    return {"n": len(by_kind) and sum(by_kind.values()) or 0,
            "by_kind": by_kind, "by_result": by_result,
            "support_n": len(support_refs), "contradict_n": len(contradict_refs),
            "unknown_n": by_result.get("unknown", 0),
            "support_refs": sorted(set(support_refs)), "contradict_refs": sorted(set(contradict_refs))}


def answer_confidence_from_evidence(evidence: Optional[Iterable[Dict[str, Any]]]) -> float:
    """确定性规则：answer_confidence 从证据覆盖/验证类型算，不由模型自评。"""
    s = summarize_evidence(evidence)
    if s["support_n"] == 0:
        return 0.0
    ext = set()
    val = set()
    other = set()
    for ref in s["support_refs"]:
        kind, _, rest = ref.partition(":")
        if kind in ("external_judge", "sandbox"):
            ext.add(rest)
        elif kind in ("validator", "constraint"):
            val.add(rest)
        else:
            other.add(rest)
    conf = 0.50 + 0.15 * min(2, len(ext)) + 0.10 * min(3, len(val)) + 0.06 * min(2, len(other))
    if s["unknown_n"] > 0:
        conf -= 0.05
    return round(max(0.10, min(0.95, conf)), 4)


def judge_claim(*, evidence: Optional[Iterable[Dict[str, Any]]] = None, empty: bool = False,
                placeholder: bool = False, abstain_reason: str = "",
                conflict_unresolved: bool = False,
                external_winner: str = "",
                rule_resolution: str = "") -> Dict[str, Any]:
    """三态判定 + 置信 + 是否弃答。

    external_winner: "" | "pass" | "fail"（外部裁判裁决；只有 external verifier 的结果可传）。
    rule_resolution: v7.3 冲突裁决方法名（如 "rule_struct_verified" / "agree"）；非空且已有支持证据时
                     视为冲突已裁决 → SUPPORTED；空则沿用 v7.1 行为（冲突未决 → UNKNOWN 弃答）。
    """
    ev = normalize_evidence(evidence)
    s = summarize_evidence(ev)
    if empty or placeholder:
        return {"support_state": "UNKNOWN", "answer_confidence": 0.0, "abstain": True,
                "reason": abstain_reason or ("empty_answer" if empty else "placeholder"),
                "conflict_count": 0, "summary": s}
    if rule_resolution and s["support_n"] > 0:
        return {"support_state": "SUPPORTED",
                "answer_confidence": answer_confidence_from_evidence(ev),
                "abstain": False, "reason": f"conflict_resolved_by_rule:{rule_resolution}",
                "conflict_count": max(0, s["contradict_n"]), "summary": s}
    if conflict_unresolved:
        return {"support_state": "UNKNOWN", "answer_confidence": 0.0, "abstain": True,
                "reason": "conflict_unresolved", "conflict_count": max(1, s["contradict_n"]), "summary": s}
    if not ev or s["support_n"] == 0:
        if s["contradict_n"] > 0 or external_winner == "fail":
            return {"support_state": "CONTRADICTED", "answer_confidence": 0.0, "abstain": True,
                    "reason": "evidence_contradicted", "conflict_count": max(1, s["contradict_n"]), "summary": s}
        return {"support_state": "UNKNOWN", "answer_confidence": 0.0, "abstain": True,
                "reason": "no_evidence", "conflict_count": 0, "summary": s}
    if s["contradict_n"] > 0:
        if external_winner == "pass":
            # 外部裁判（独立）裁决通过：矛盾被裁决，按支持计
            return {"support_state": "SUPPORTED",
                    "answer_confidence": answer_confidence_from_evidence(ev),
                    "abstain": False, "reason": "conflict_resolved_by_external_judge",
                    "conflict_count": s["contradict_n"], "summary": s}
        return {"support_state": "UNKNOWN", "answer_confidence": 0.0, "abstain": True,
                "reason": "evidence_conflict_unresolved", "conflict_count": s["contradict_n"], "summary": s}
    return {"support_state": "SUPPORTED", "answer_confidence": answer_confidence_from_evidence(ev),
            "abstain": False, "reason": "", "conflict_count": 0, "summary": s}


def resolve_conflict(*, bare: str = "", final: str = "", draft: Optional[Dict[str, Any]] = None,
                     grounding: Optional[Dict[str, Any]] = None, grounding_min: float = 0.30,
                     reason_words_min: float = 0.75) -> Dict[str, Any]:
    """v7.3 冲突裁决（白皮书 v1.1 更新 1）：只用规则/过程校验器裁决 bare vs structured 冲突，不读 gold。

    规则顺序（可复现、确定）：
      R1 bare==final 且都非空          → resolved, method="agree", winner=final
      R2 冲突：draft 完整(format_ok & one_retained & consistent) 且 grounding_ok
                                        → resolved, method="rule_struct_verified", winner=final
      R3 冲突且 draft 不完整/无依据      → unresolved（弃答）
      R4 只有 final（无 bare）：draft 完整且 grounding_ok → resolved, method="single_struct_verified"
      R5 只有 bare / 都空               → unresolved
    注意：这里不读 gold；只回答“哪个来源有过程证据支持”，正确与否由外部判分。
    """
    b = str(bare or "").strip()
    f = str(final or "").strip()
    d = draft if isinstance(draft, dict) else {}
    g = grounding if isinstance(grounding, dict) else {}
    format_ok = bool(d.get("format_ok"))
    one_ret = bool(d.get("one_retained"))
    consistent = bool(d.get("consistent"))
    gr_ok = (float(g.get("grounding") or 0.0) >= float(grounding_min)
             and float(g.get("reason_words") or 0.0) >= float(reason_words_min))
    draft_complete = format_ok and one_ret and consistent
    if b and f and b == f:
        return {"resolved": True, "winner": f, "method": "agree", "reason": "both_sources_agree"}
    if b and f and b != f:
        if draft_complete and gr_ok:
            return {"resolved": True, "winner": f, "method": "rule_struct_verified",
                    "reason": "draft_complete_and_grounded"}
        return {"resolved": False, "winner": "", "method": "unresolved",
                "reason": f"conflict_no_rule_evidence(draft_complete={draft_complete},grounded={gr_ok})"}
    if f and not b:
        if draft_complete and gr_ok:
            return {"resolved": True, "winner": f, "method": "single_struct_verified",
                    "reason": "only_structured_and_verified"}
        return {"resolved": False, "winner": "", "method": "unresolved",
                "reason": f"single_struct_unverified(draft_complete={draft_complete},grounded={gr_ok})"}
    return {"resolved": False, "winner": "", "method": "unresolved",
            "reason": "empty_source" if not f else "bare_only"}


def build_claim(*, claim_id: str, task_id: str, trace_id: str, answer: str,
                support_state: str, answer_confidence: float, route_confidence: Optional[float],
                evidence: Iterable[Dict[str, Any]], verifier: Optional[Dict[str, Any]] = None,
                conflict_count: int = 0, empty: bool = False, abstain: bool = False,
                route: str = "", seed_ids: Optional[List[str]] = None) -> Dict[str, Any]:
    if support_state not in SUPPORT_STATES:
        raise ValueError(f"bad support_state: {support_state}")
    ev = normalize_evidence(evidence)
    v = dict(verifier or {})
    claim: Dict[str, Any] = {
        "claim_id": str(claim_id), "task_id": str(task_id), "trace_id": str(trace_id),
        "answer": str(answer), "support_state": support_state,
        "answer_confidence": round(float(answer_confidence or 0.0), 4),
        "route_confidence": (None if route_confidence is None else round(float(route_confidence), 4)),
        "evidence": ev,
        "verifier": {"external": bool(v.get("external")),
                     "winner": str(v.get("winner") or "none"),
                     "evidence_refs": [str(x)[:200] for x in (v.get("evidence_refs") or [])][:8]},
        "conflict_count": int(conflict_count or 0), "empty": bool(empty), "abstain": bool(abstain),
        "route": str(route or ""), "seed_ids": [str(x) for x in (seed_ids or [])],
        "created_at": time.time(),
    }
    claim["claim_sha256"] = sha256_obj(claim)
    return claim


class EvidenceLedger:
    """evidence_ledger.jsonl：每条 = {seq, prev, sha256, claim}，哈希链可校验/定位篡改/回滚/回放。"""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if not self.path.exists():
            self.path.touch()

    # ---- 写 ----
    def _lines(self) -> List[str]:
        if not self.path.exists():
            return []
        return [x for x in self.path.read_text(encoding="utf-8").splitlines() if x.strip()]

    def _last(self) -> Dict[str, Any]:
        lines = self._lines()
        if not lines:
            return {}
        try:
            return json.loads(lines[-1])
        except Exception:  # noqa: BLE001
            return {}

    def append(self, claim: Dict[str, Any]) -> Dict[str, Any]:
        c = dict(claim)
        c.pop("claim_sha256", None)
        body = {"seq": int(self._last().get("seq") or 0) + 1, "ts": time.time(), "claim": c}
        body["prev"] = str(self._last().get("sha256") or GENESIS)
        body["sha256"] = sha256_obj(body)
        with self.path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(body, ensure_ascii=False) + "\n")
        return body

    # ---- 读/校验 ----
    def read(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for line in self._lines():
            try:
                out.append(json.loads(line))
            except Exception:  # noqa: BLE001
                out.append({"_invalid": line[:120]})
        return out

    def verify(self) -> Dict[str, Any]:
        prev, n = GENESIS, 0
        for rec in self.read():
            n += 1
            if "_invalid" in rec:
                return {"ok": False, "reason": "invalid_json", "at": n, "claim_id": ""}
            body = {k: v for k, v in rec.items() if k != "sha256"}
            cid = str((rec.get("claim") or {}).get("claim_id") or "")
            if rec.get("prev") != prev:
                return {"ok": False, "reason": "prev_mismatch", "at": n, "claim_id": cid}
            if rec.get("sha256") != sha256_obj(body):
                return {"ok": False, "reason": "sha_mismatch", "at": n, "claim_id": cid}
            claim = dict(rec.get("claim") or {})
            given = claim.pop("claim_sha256", None)
            if given is not None and given != sha256_obj(claim):
                return {"ok": False, "reason": "claim_sha_mismatch", "at": n, "claim_id": cid}
            prev = str(rec.get("sha256"))
        return {"ok": True, "n": n, "head": prev}

    def replay(self, *, claim_id: str = "", trace_id: str = "", task_id: str = "") -> List[Dict[str, Any]]:
        rows = []
        for rec in self.read():
            c = rec.get("claim") or {}
            if claim_id and c.get("claim_id") != claim_id:
                continue
            if trace_id and c.get("trace_id") != trace_id:
                continue
            if task_id and c.get("task_id") != task_id:
                continue
            rows.append(rec)
        return rows

    def summarize(self, limit: int = 0) -> Dict[str, Any]:
        rows = self.read()
        if limit:
            rows = rows[-limit:]
        states: Dict[str, int] = {}
        conf_sum, n = {"SUPPORTED": 0.0, "CONTRADICTED": 0.0, "UNKNOWN": 0.0}, 0
        abstain_n = 0
        ev_kind: Dict[str, int] = {}
        for rec in rows:
            c = rec.get("claim") or {}
            st = str(c.get("support_state") or "UNKNOWN")
            states[st] = states.get(st, 0) + 1
            conf_sum[st] = conf_sum.get(st, 0.0) + float(c.get("answer_confidence") or 0.0)
            abstain_n += int(bool(c.get("abstain")))
            for e in c.get("evidence") or []:
                k = str(e.get("kind") or "")
                ev_kind[k] = ev_kind.get(k, 0) + 1
            n += 1
        return {"n": n, "states": states, "abstain_n": abstain_n,
                "mean_conf": {k: round(v / max(1, states.get(k, 0)), 4) for k, v in conf_sum.items()},
                "evidence_kinds": ev_kind, "chain": self.verify()}

    # ---- 快照/回滚 ----
    def snapshot(self) -> Dict[str, Any]:
        lines = self._lines()
        return {"n": len(lines), "head": str(self._last().get("sha256") or GENESIS),
                "ts": time.time()}

    def restore(self, snap: Dict[str, Any]) -> Dict[str, Any]:
        """回滚到快照时的前缀；只允许回滚到本账本真实存在过的前缀（校验 head），否则拒绝。"""
        n = int((snap or {}).get("n") or 0)
        head = str((snap or {}).get("head") or GENESIS)
        lines = self._lines()
        if n < 0 or n > len(lines):
            return {"ok": False, "reason": "bad_snapshot_n", "n": n, "have": len(lines)}
        prefix = lines[:n]
        cur_head = GENESIS
        if prefix:
            try:
                cur_head = str(json.loads(prefix[-1]).get("sha256") or "")
            except Exception:  # noqa: BLE001
                cur_head = ""
        if cur_head != head:
            return {"ok": False, "reason": "head_mismatch", "expected": head, "actual": cur_head}
        tmp = self.path.with_suffix(self.path.suffix + ".tmp")
        tmp.write_text(("\n".join(prefix) + "\n") if prefix else "", encoding="utf-8")
        os.replace(tmp, self.path)
        return {"ok": True, "n": n, "dropped": len(lines) - n}


# ------------------------- 各来源 → EvidenceRecord 适配器 -------------------------

def records_from_validator(result: Optional[Dict[str, Any]], *, prefix: str = "") -> List[Dict[str, Any]]:
    """output_validators.check_pair 结果 → validator EvidenceRecord 列表。"""
    out: List[Dict[str, Any]] = []
    if not isinstance(result, dict):
        return out
    for r in (result.get("results") or [])[:12]:
        rule = str(r.get("rule") or "rule")
        ok = bool(r.get("passed"))
        out.append(make_record("validator", f"{prefix}{rule}", quote=str(r.get("actual") or "")[:200],
                               verifier="output_validators", result="support" if ok else "contradict",
                               extra={"fn": r.get("fn", ""), "call": str(r.get("call") or "")[:120]}))
    return out


def records_from_constraint(enforce_result: Optional[Dict[str, Any]], *, ref_prefix: str = "") -> List[Dict[str, Any]]:
    """ConstraintGuard.enforce 结果 → constraint EvidenceRecord 列表。"""
    out: List[Dict[str, Any]] = []
    if not isinstance(enforce_result, dict):
        return out
    viol = list(enforce_result.get("violations") or [])
    if viol:
        for v in viol[:8]:
            out.append(make_record("constraint", f"{ref_prefix}{v}", quote="; ".join(viol)[:200],
                                   verifier="ConstraintGuard", result="contradict"))
    elif "allowed" in enforce_result:
        out.append(make_record("constraint", f"{ref_prefix}allowed", quote="no violation",
                               verifier="ConstraintGuard", result="support"))
    return out


def records_from_verdict(verdict: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """external verifier 结果 → external_judge/sandbox EvidenceRecord 列表（仅 external=True 采信）。"""
    out: List[Dict[str, Any]] = []
    if not isinstance(verdict, dict) or not verdict.get("external"):
        return out
    winner = str(verdict.get("winner") or "none")
    kind = str(verdict.get("kind") or "external")
    res = "support" if winner == "pass" else ("contradict" if winner in ("fail", "base", "error") else "unknown")
    out.append(make_record("external_judge", f"verifier:{kind}:{winner}", quote=str(verdict.get("error") or "")[:200],
                           verifier=str(verdict.get("kind") or "external"), result=res,
                           extra={"kind_detail": kind}))
    return out


def records_from_exec(exec_result: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """本地 sandbox 执行结果 → sandbox EvidenceRecord（可观察工具证据，不是 gold 标签）。"""
    out: List[Dict[str, Any]] = []
    if not isinstance(exec_result, dict):
        return out
    if exec_result.get("passed") is True:
        out.append(make_record("sandbox", "sandbox:passed", quote=str(exec_result.get("stdout") or "")[-200:],
                               verifier="LocalCodeSandbox", result="support"))
    elif exec_result.get("passed") is False:
        out.append(make_record("sandbox", "sandbox:failed", quote=str(exec_result.get("stderr") or exec_result.get("stdout") or "")[-200:],
                               verifier="LocalCodeSandbox", result="contradict"))
    return out


__all__ = ["SUPPORT_STATES", "EVIDENCE_KINDS", "RESULTS", "ABSTAIN_TEXT", "GENESIS",
           "sha256_text", "sha256_obj", "make_record", "normalize_evidence", "summarize_evidence",
           "answer_confidence_from_evidence", "judge_claim", "resolve_conflict", "build_claim", "EvidenceLedger",
           "records_from_validator", "records_from_constraint", "records_from_verdict", "records_from_exec"]