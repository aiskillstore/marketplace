# -*- coding: utf-8 -*-
"""external_judge.py —— 外部裁判接线：只有测试/rubric/外部函数能决定真假。

不接受模型自评作为 external verdict；无外判时返回 external=False/none。
"""
from __future__ import annotations

from typing import Any, Callable, Dict, Optional

from .tools import LocalCodeSandbox, extract_code


def normalize_verdict(verdict: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    v = dict(verdict or {})
    if "winner" not in v and "passed" in v:
        v["winner"] = "pass" if v.get("passed") else "fail"
    v["external"] = bool(v.get("external"))
    v["winner"] = str(v.get("winner") or "none")
    return v


class ExternalJudge:
    """把外部函数包成 runtime verifier；self_report=True 一律拒绝。"""

    def __init__(self, fn: Optional[Callable[..., Dict[str, Any]]] = None,
                 *, name: str = "external") -> None:
        self.fn = fn
        self.name = name
        self.calls = 0

    def __call__(self, task: Dict[str, Any], answer: str, exec_result: Dict[str, Any],
                 decision: Dict[str, Any]) -> Dict[str, Any]:
        if self.fn is None:
            return {"external": False, "winner": "none", "error": "no_external_judge"}
        self.calls += 1
        self_report = bool(task.get("self_report") or task.get("model_self_verdict"))
        if self_report:
            return {"external": False, "winner": "none", "error": "self_report_rejected"}
        try:
            v = normalize_verdict(self.fn(task, answer, exec_result, decision) or {})
        except Exception as exc:  # noqa: BLE001
            return {"external": False, "winner": "error",
                    "error": f"{type(exc).__name__}: {exc}"[:200]}
        # 外判函数返回必须显式 external=True 才采信
        return v


def make_pytest_judge(sandbox: Optional[LocalCodeSandbox] = None,
                      *, timeout_s: int = 20) -> Callable[..., Dict[str, Any]]:
    """用真实 LocalCodeSandbox 跑 task.tests；非 Docker，本机子进程隔离。"""
    sb = sandbox or LocalCodeSandbox(timeout_s=timeout_s)

    def _judge(task: Dict[str, Any], answer: str, exec_result: Dict[str, Any],
               decision: Dict[str, Any]) -> Dict[str, Any]:
        code = extract_code(str(answer or ""))
        if not code.strip():
            return {"external": True, "winner": "fail", "error": "empty_code",
                    "kind": "code", "evidence_refs": []}
        res = sb.run(code, task.get("tests") or task.get("tests_code") or "")
        passed = bool(res.get("passed"))
        return {"external": True, "winner": "pass" if passed else "fail",
                "error": "" if passed else str(res.get("stderr") or res.get("stdout") or
                                               "pytest failed")[-500:],
                "exit_code": res.get("exit_code"), "evidence_refs": ["pytest:pass" if passed else "pytest:fail"],
                "kind": "code", "isolation": "local_subprocess_no_container"}

    return _judge