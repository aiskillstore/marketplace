# -*- coding: utf-8 -*-
"""output_validators.py —— v6.11 第二刀：项目约定的“可执行校验器”（工具/verifier 侧，不塞 prompt）。

7 条项目约定规则：
  err_runtimeerror  输入校验失败一律 raise RuntimeError
  none_on_empty     解析/查找类函数空输入一律返回 None
  cents_int         对外金额一律“分”为单位的 int
  date_ddmmyyyy     日期一律 DD/MM/YYYY（两位补零）
  page_zero_based   分页页码从 0 开始（起始下标 = page * size）
  round_half_up     金额四舍五入一律 ROUND_HALF_UP
  code_only         最终输出必须是完整可运行、定义目标函数的 Python 代码

每条规则用独立探针（不是题目断言、不读 gold）检查给定代码；失败时输出
{rule, expected, actual, sample, message} 供失败回灌。纯本地 subprocess，无网络。
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Dict, List

RULES: Dict[str, str] = {
    "err_runtimeerror": "输入校验失败一律 raise RuntimeError（不要 ValueError/TypeError/AssertionError）",
    "none_on_empty": "解析/查找类函数遇到空输入一律返回 None（不要 []、{} 或空字符串）",
    "cents_int": "对外返回金额一律以“分”为单位的整数（1 元 = 100 分），不接受浮点元",
    "date_ddmmyyyy": "对外输出的日期一律是 DD/MM/YYYY（日/月/年，两位补零）",
    "page_zero_based": "分页页码从 0 开始（首页 page=0，起始下标 = page * size）",
    "round_half_up": "金额四舍五入一律 ROUND_HALF_UP（0.5 进位，不用 Python 内置 round 的银行家舍入）",
    "code_only": "只输出完整可运行的 Python 代码，并在顶层定义题目要求的函数",
}

_PROBE_RUNNER = r'''
import json, sys, traceback
code_path, call_expr, expect_kind = sys.argv[1], sys.argv[2], sys.argv[3]
ns = {"__name__": "solution"}
try:
    exec(compile(open(code_path, encoding="utf-8").read(), "solution.py", "exec"), ns)
except Exception as e:
    print(json.dumps({"status": "load_error", "exception": type(e).__name__, "msg": str(e)[:300]}))
    sys.exit(0)
try:
    val = eval(call_expr, ns)
    out = {"status": "ok", "value": val, "type": type(val).__name__}
except Exception as e:
    out = {"status": "raised", "exception": type(e).__name__, "msg": str(e)[:300]}
try:
    print(json.dumps(out, ensure_ascii=False, default=str))
except Exception:
    print(json.dumps({"status": "unserializable", "type": type(val).__name__}))
'''


def run_probe(code: str, call_expr: str, expect_kind: str = "", timeout_s: float = 12.0) -> Dict[str, Any]:
    """在本地子进程里执行候选代码并求值 call_expr，返回 {status, value/exception, type}。"""
    code = str(code or "")
    if not code.strip():
        return {"status": "load_error", "exception": "EmptyCode", "msg": "空代码"}
    with tempfile.TemporaryDirectory(prefix="xy_val_") as td:
        d = Path(td)
        (d / "solution.py").write_text(code, encoding="utf-8")
        (d / "_probe.py").write_text(_PROBE_RUNNER, encoding="utf-8")
        try:
            p = subprocess.run([sys.executable, "-X", "utf8", str(d / "_probe.py"),
                                str(d / "solution.py"), call_expr, str(expect_kind)],
                               capture_output=True, text=True, timeout=timeout_s, cwd=str(d))
        except subprocess.TimeoutExpired:
            return {"status": "timeout", "exception": "Timeout", "msg": "探针超时"}
        line = ""
        for ln in reversed((p.stdout or "").strip().splitlines()):
            if ln.strip().startswith("{"):
                line = ln.strip()
                break
        if not line:
            return {"status": "no_output", "exception": "NoOutput",
                    "msg": ((p.stderr or "") + (p.stdout or ""))[-300:]}
        try:
            return json.loads(line)
        except Exception as exc:  # noqa: BLE001
            return {"status": "bad_json", "exception": type(exc).__name__, "msg": line[:200]}


def _fmt(v: Any) -> str:
    return json.dumps(v, ensure_ascii=False, default=str)[:120]


def validate_probe(rule_id: str, fn_name: str, code: str, probe: Dict[str, Any]) -> Dict[str, Any]:
    """按规则校验一条探针。

    probe 字段：
      call        探针调用表达式（如 "to_cents('2.50')"）
      expect_kind ok_is_none | ok_equals | raises | ok_regex
      expect      期望值 / 异常类型 / 正则
      sample      给 7B 的样例说明（仅用于回灌文案）
    """
    call = str(probe.get("call") or "")
    kind = str(probe.get("expect_kind") or "")
    expect = probe.get("expect")
    res = run_probe(code, call, kind)
    ok = False
    actual: Any = res.get("value", res.get("exception"))
    if kind == "raises":
        ok = res.get("status") == "raised" and res.get("exception") == str(expect)
        actual = res.get("exception") if res.get("status") == "raised" else (
            f"未抛异常，返回 {_fmt(res.get('value'))}" if res.get("status") == "ok" else res.get("status"))
    elif kind == "ok_is_none":
        ok = res.get("status") == "ok" and res.get("value") is None
    elif kind == "ok_equals":
        if res.get("status") == "ok":
            got = res.get("value")
            ok = (type(got) is type(expect) or not isinstance(expect, bool)) and got == expect
            # cents_int 额外要求 int（不接受 float 或 str）
            if ok and rule_id == "cents_int":
                ok = res.get("type") == "int"
    elif kind == "ok_regex":
        import re
        if res.get("status") == "ok":
            got = res.get("value")
            ok = isinstance(got, (str, int, float)) and re.fullmatch(str(expect), str(got)) is not None
    out = {"rule": rule_id, "rule_desc": RULES.get(rule_id, ""), "fn": fn_name, "call": call,
           "expect": expect, "expect_kind": kind, "actual": actual, "passed": bool(ok),
           "sample": str(probe.get("sample") or "")}
    if not ok:
        out["message"] = (f"违反项目约定[{rule_id}]：{RULES.get(rule_id, '')}。"
                          f"调用 {call} 时期望 {kind}={_fmt(expect)}，实际={_fmt(actual)}。")
    return out


def validate_code_only(fn_name: str, code: str) -> Dict[str, Any]:
    """规则 code_only：语法正确、顶层定义目标函数、不含解释性围栏文本。"""
    import ast
    src = str(code or "")
    ok = False
    actual = ""
    try:
        tree = ast.parse(src)
        defs = [n.name for n in tree.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        ok = fn_name in defs
        actual = f"defs={defs[:8]}"
    except SyntaxError as exc:
        actual = f"SyntaxError: {exc.msg}"
    out = {"rule": "code_only", "rule_desc": RULES["code_only"], "fn": fn_name,
           "call": f"ast.parse / def {fn_name}", "expect": f"顶层定义 {fn_name} 且无语法错误",
           "expect_kind": "static", "actual": actual, "passed": bool(ok),
           "sample": ("只输出完整可运行的 Python 代码，例如：def %s(...): ...（不要解释）" % fn_name)}
    if not ok:
        out["message"] = (f"违反项目约定[code_only]：{RULES['code_only']}。期望顶层定义 {fn_name}，实际={actual}。")
    return out


def check_pair(fn_name: str, code: str, probes: List[Dict[str, Any]]) -> Dict[str, Any]:
    """对一道题执行全部约定校验（code_only + 各探针），返回汇总与失败反馈文本。"""
    results = [validate_code_only(fn_name, code)]
    if results[0]["passed"]:
        for p in probes:
            results.append(validate_probe(str(p["rule"]), fn_name, code, p))
    failed = [r for r in results if not r["passed"]]
    feedback = "\n".join(r["message"] for r in failed)
    if feedback:
        feedback += ("\n请只修正被指出的项目约定，保留其余已正确的逻辑，重新输出完整可运行 Python 代码（只输出代码）。")
    return {"passed": not failed, "n_rules": len(results), "n_failed": len(failed),
            "results": results, "feedback": feedback,
            "failed_rules": [r["rule"] for r in failed]}


__all__ = ["RULES", "run_probe", "validate_probe", "validate_code_only", "check_pair"]