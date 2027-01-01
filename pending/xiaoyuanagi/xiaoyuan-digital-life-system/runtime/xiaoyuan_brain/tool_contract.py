# -*- coding: utf-8 -*-
"""tool_contract.py —— v7.14 C7 工具契约层（不改 ToolRegistry 本体，只外包一层）。

提供（白皮书 §2 C7）：
  1. 鉴权：按调用者（caller）授予 scope 集合；工具契约声明 required_scopes；
     缺 scope → blocked=True, error.code="scope_denied"（不重试、不计费）。
  2. 重试：仅对可重试错误（timeout / tool_exception / 5xx / unavailable）且契约声明 idempotent 的工具重试，
     上限 max_retries；被策略拦截（policy）与参数错不重试。
  3. 超时：契约 timeout_s 可覆盖工具默认超时；透传给 ToolRegistry.call(timeout_s=...)。
  4. 成本预算：每次调用扣 cost_units；超预算 → error.code="budget_exhausted"（不发起调用）。
  5. 错误 schema 统一：{code, message, retryable, row, case, expected, actual, format, tool, tool_version}
     便于裁判/审计/回灌；每次调用（含重试）落一行 JSONL 审计。
"""
from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

CONTRACT_VERSION = "tool_contract_v1"
ALL_SCOPES: Tuple[str, ...] = ("read", "compute", "write_workspace", "external", "destructive", "sandbox")

SCOPES_BY_CATEGORY: Dict[str, Tuple[str, ...]] = {
    "compute": ("compute",),
    "workspace_read": ("read",),
    "workspace_write": ("read", "write_workspace"),
    "external": ("external",),
    "sandbox": ("sandbox",),
    "destructive": ("destructive",),
}
SCOPES_BY_RISK: Dict[str, Tuple[str, ...]] = {
    "read_only": ("read",),
    "compute": ("compute",),
    "workspace_write": ("read", "write_workspace"),
    "external": ("external",),
    "destructive": ("destructive",),
}
RETRYABLE_CODES = frozenset({"tool_timeout", "tool_exception", "http_502", "http_503", "unavailable", "timeout"})


@dataclass(frozen=True)
class ToolContract:
    name: str
    required_scopes: Tuple[str, ...]
    max_retries: int = 2
    cost_units: float = 1.0
    timeout_s: Optional[float] = None
    idempotent: bool = True
    version: str = "1"

    def to_dict(self) -> Dict[str, Any]:
        return {"name": self.name, "required_scopes": list(self.required_scopes), "max_retries": self.max_retries,
                "cost_units": self.cost_units, "timeout_s": self.timeout_s, "idempotent": self.idempotent,
                "version": self.version}


def derive_contracts(registry: Any) -> Dict[str, ToolContract]:
    """从 ToolRegistry 的 ToolSpec(category, risk) 推导默认契约。"""
    out: Dict[str, ToolContract] = {}
    for name in registry.names():
        spec = registry.get(name)
        cat = str(getattr(spec, "category", "") or "")
        risk = str(getattr(spec, "risk", "") or "")
        scopes = SCOPES_BY_CATEGORY.get(cat) or SCOPES_BY_RISK.get(risk) or ("read",)
        idem = "destructive" not in scopes and not bool(getattr(spec, "requires_approval", False))
        out[name] = ToolContract(name=name, required_scopes=tuple(scopes), max_retries=2, cost_units=1.0,
                                 timeout_s=float(getattr(spec, "timeout_s", 10.0) or 10.0),
                                 idempotent=idem, version="1")
    return out


def error_schema(code: str, message: str = "", *, retryable: bool = False, tool: str = "",
                 tool_version: str = "", row: Optional[int] = None, case: Optional[str] = None,
                 expected: Any = None, actual: Any = None, fmt: Optional[str] = None,
                 detail: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    return {"code": str(code), "message": str(message)[:300], "retryable": bool(retryable),
            "tool": str(tool), "tool_version": str(tool_version), "row": row, "case": case,
            "expected": expected, "actual": actual, "format": fmt, "detail": dict(detail or {})}


class ToolContractLayer:
    def __init__(self, registry: Any, *, contracts: Optional[Mapping[str, ToolContract]] = None,
                 grants: Optional[Mapping[str, Iterable[str]]] = None,
                 default_grant: Iterable[str] = ("read", "compute"),
                 budget_units: float = 200.0, audit_path: Optional[str | Path] = None,
                 retry_backoff_s: float = 0.0) -> None:
        self.registry = registry
        self.contracts: Dict[str, ToolContract] = dict(contracts) if contracts is not None else derive_contracts(registry)
        self.grants: Dict[str, set] = {"agent": set(default_grant)}
        for k, v in (grants or {}).items():
            self.grants[str(k)] = set(v)
        self.budget_units = float(budget_units)
        self.budget_spent = 0.0
        self.audit_path = Path(audit_path) if audit_path else None
        self.retry_backoff_s = float(retry_backoff_s)
        self.records: List[Dict[str, Any]] = []

    # ---------------- 工具/契约管理
    def register_contract(self, c: ToolContract) -> None:
        self.contracts[c.name] = c

    def grant(self, caller: str, scopes: Iterable[str]) -> None:
        self.grants.setdefault(str(caller), set()).update(set(scopes))

    def _contract_for(self, name: str) -> ToolContract:
        if name in self.contracts:
            return self.contracts[name]
        spec = self.registry.get(name) if hasattr(self.registry, "get") else None
        if spec is None:
            return ToolContract(name=name, required_scopes=("read",))
        cat = str(getattr(spec, "category", "") or "")
        risk = str(getattr(spec, "risk", "") or "")
        scopes = SCOPES_BY_CATEGORY.get(cat) or SCOPES_BY_RISK.get(risk) or ("read",)
        return ToolContract(name=name, required_scopes=tuple(scopes),
                           timeout_s=float(getattr(spec, "timeout_s", 10.0) or 10.0))

    def _audit(self, rec: Dict[str, Any]) -> None:
        self.records.append(rec)
        if self.audit_path is not None:
            self.audit_path.parent.mkdir(parents=True, exist_ok=True)
            with self.audit_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False, default=str) + "\n")

    # ---------------- 契约化调用
    def call(self, name: str, args: Optional[Dict[str, Any]] = None, *, caller: str = "agent",
             trace_id: str = "", timeout_s: Optional[float] = None) -> Dict[str, Any]:
        t0 = time.time()
        name = str(name)
        c = self._contract_for(name)

        def done(ok: bool, **kw: Any) -> Dict[str, Any]:
            env = {"ok": bool(ok), "tool": name, "contract_version": CONTRACT_VERSION, "tool_version": c.version,
                   "caller": caller, "trace_id": trace_id, "attempts": 0, "blocked": False, "cost_units": 0.0,
                   "budget_spent": round(self.budget_spent, 4), "budget_remaining": round(max(0.0, self.budget_units - self.budget_spent), 4),
                   "error": None, "result": None, "elapsed_s": round(time.time() - t0, 4)}
            env.update(kw)
            if env["ok"]:
                self.budget_spent += float(env.get("cost_units", 0.0))
                env["budget_spent"] = round(self.budget_spent, 4)
                env["budget_remaining"] = round(max(0.0, self.budget_units - self.budget_spent), 4)
            self._audit({k: v for k, v in env.items() if k != "result"})
            return env

        # 1) 工具是否存在（先看 registry 是否有该工具 / 契约里声明）
        spec = self.registry.get(name) if hasattr(self.registry, "get") else None
        if spec is None and name not in self.contracts:
            return done(False, blocked=True,
                        error=error_schema("unknown_tool", f"unknown tool: {name}", tool=name,
                                           fmt="tool_name", expected="registered_tool", actual=name))

        # 2) 鉴权（scope）
        have = self.grants.get(str(caller), set())
        missing = [s for s in c.required_scopes if s not in have]
        if missing:
            return done(False, blocked=True,
                        error=error_schema("scope_denied", f"caller '{caller}' lacks scope(s): {missing}",
                                           tool=name, tool_version=c.version, expected=sorted(c.required_scopes),
                                           actual=sorted(have), fmt="scope_set", detail={"missing": missing}))

        # 3) 预算检查（调用前拒绝，不发起副作用）
        if self.budget_spent + c.cost_units > self.budget_units + 1e-9:
            return done(False, blocked=True,
                        error=error_schema("budget_exhausted", "tool cost budget exhausted", tool=name,
                                           tool_version=c.version, expected=f"<= {self.budget_units}",
                                           actual=f"{self.budget_spent}+{c.cost_units}", fmt="cost_units"))

        # 4) 执行 + 重试
        eff_timeout = timeout_s if timeout_s is not None else c.timeout_s
        attempts = 0
        last_err: Optional[Dict[str, Any]] = None
        for attempt in range(1, c.max_retries + 2):
            attempts = attempt
            rec = self.registry.call(name, args or {}, timeout_s=eff_timeout, trace_id=trace_id)
            if rec.get("ok"):
                return done(True, attempts=attempts, result=rec.get("result"), cost_units=c.cost_units, blocked=False,
                            error=None, registry_elapsed_s=rec.get("elapsed_s"))
            code = str(rec.get("error") or ("timeout" if rec.get("timeout") else "tool_error"))
            blocked = bool(rec.get("blocked"))
            if blocked:
                return done(False, attempts=attempts, blocked=True,
                            error=error_schema(code, f"blocked by registry policy: {code}", tool=name,
                                               tool_version=c.version, retryable=False, fmt="policy"))
            if code.startswith("missing_arg:") or code.startswith("unexpected_arg:") or code == "bad_args_type":
                return done(False, attempts=attempts,
                            error=error_schema("invalid_args", rec.get("error", ""), tool=name,
                                               tool_version=c.version, retryable=False, fmt="json_schema",
                                               expected=rec.get("error", "").split(":", 1)[-1],
                                               actual=str(args)[:120]))
            retryable = code in RETRYABLE_CODES and c.idempotent
            last_err = error_schema(code, rec.get("exc") or rec.get("error") or "tool failed", tool=name,
                                    tool_version=c.version, retryable=retryable, fmt="registry_error",
                                    detail={"attempt": attempt})
            if not retryable or attempt > c.max_retries:
                break
            if self.retry_backoff_s > 0:
                time.sleep(self.retry_backoff_s * attempt)
        return done(False, attempts=attempts, blocked=False, error=last_err,
                    cost_units=0.0 if not (last_err and last_err.get("code") == "tool_timeout") else 0.0)

    def summary(self) -> Dict[str, Any]:
        by_code: Dict[str, int] = {}
        n_ok = 0
        for r in self.records:
            if r.get("ok"):
                n_ok += 1
            elif r.get("error"):
                c = str(r["error"].get("code"))
                by_code[c] = by_code.get(c, 0) + 1
        return {"calls": len(self.records), "ok": n_ok, "errors_by_code": by_code,
                "budget_spent": round(self.budget_spent, 4), "budget_units": self.budget_units,
                "n_contracts": len(self.contracts),
                "contracts": {k: v.to_dict() for k, v in self.contracts.items()}}


__all__ = ["CONTRACT_VERSION", "ALL_SCOPES", "ToolContract", "derive_contracts", "error_schema",
           "ToolContractLayer", "RETRYABLE_CODES"]