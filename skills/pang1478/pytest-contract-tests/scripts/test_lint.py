#!/usr/bin/env python3
"""pytest 测试质量静态体检（只读、零依赖、不联网、不执行测试代码）。

输出的是“待核实线索”，并非最终结论；每条命中都需结合上下文判断。
"""
import argparse
import ast
import json
import os
import sys

SKIP_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", ".pytest_cache", "dist", "build"}


def iter_test_files(root):
    if os.path.isfile(root):
        return [root]
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for name in sorted(filenames):
            if name.startswith("test_") and name.endswith(".py"):
                out.append(os.path.join(dirpath, name))
    return out


def check_file(path, root):
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            source = fh.read()
        tree = ast.parse(source, filename=path)
    except (OSError, SyntaxError) as exc:
        return [{"file": os.path.relpath(path, root), "line": 1, "rule": "PARSE-ERROR",
                 "severity": "High", "message": f"无法解析 Python 文件: {exc}"}]
    findings = []
    rel = os.path.relpath(path, root)
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.name.startswith("test_"):
            has_assert = any(isinstance(n, (ast.Assert, ast.Raise)) for n in ast.walk(node))
            # pytest.raises 作为 with 上下文使用时也是断言
            for n in ast.walk(node):
                if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "raises":
                    has_assert = True
            if not has_assert:
                findings.append({"file": rel, "line": node.lineno, "rule": "NO-ASSERT",
                                 "severity": "High", "message": f"测试 {node.name} 未见断言或 raises，可能是无效测试"})
            if any(isinstance(n, ast.Call) and (
                (isinstance(n.func, ast.Name) and n.func.id == "sleep")
                or (isinstance(n.func, ast.Attribute) and n.func.attr == "sleep")
            ) for n in ast.walk(node)):
                findings.append({"file": rel, "line": node.lineno, "rule": "SLEEP-IN-TEST",
                                 "severity": "Medium", "message": f"测试 {node.name} 调用 sleep，建议注入时钟或冻结时间"})
            for n in ast.walk(node):
                if isinstance(n, ast.ExceptHandler) and n.type is None:
                    findings.append({"file": rel, "line": n.lineno, "rule": "BARE-EXCEPT",
                                     "severity": "Medium", "message": "裸 except 会吞掉意外异常"})
        if isinstance(node, ast.FunctionDef):
            for dec in node.decorator_list:
                dec_name = dec.func if isinstance(dec, ast.Call) else dec
                is_fixture = (isinstance(dec_name, ast.Attribute) and dec_name.attr == "fixture") or (
                    isinstance(dec_name, ast.Name) and dec_name.id == "fixture")
                if is_fixture and isinstance(dec, ast.Call) and any(
                    isinstance(kw, ast.keyword) and kw.arg == "scope"
                    and isinstance(kw.value, ast.Constant) and kw.value.value in ("module", "session", "class")
                    for kw in dec.keywords
                ):
                    findings.append({"file": rel, "line": node.lineno, "rule": "WIDE-FIXTURE-SCOPE",
                                     "severity": "Low", "message": f"fixture {node.name} 使用宽作用域，确认无共享状态污染"})
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "parametrize":
            if not (len(node.args) >= 2 and isinstance(node.args[1], (ast.List, ast.Tuple))):
                findings.append({"file": rel, "line": node.lineno, "rule": "DYNAMIC-PARAMETRIZE",
                                 "severity": "Low", "message": "参数化数据非字面量，确认用例可读且稳定"})
    # mock 了被测模块自身的可疑线索
    if "patch" in source and "import" in source:
        for n in ast.walk(tree):
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == "patch":
                if n.args and isinstance(n.args[0], ast.Constant) and isinstance(n.args[0].value, str):
                    target = n.args[0].value
                    if target.startswith("test_") or ".test_" in target:
                        findings.append({"file": rel, "line": n.lineno, "rule": "MOCK-TEST-MODULE",
                                         "severity": "High", "message": f"疑似 mock 了测试模块自身: {target}"})
    return findings


def main():
    ap = argparse.ArgumentParser(description="pytest 测试质量静态体检（只读）")
    ap.add_argument("path", help="测试文件或目录")
    ap.add_argument("--format", choices=["markdown", "json"], default="markdown")
    args = ap.parse_args()
    if not os.path.exists(args.path):
        print(f"路径不存在: {args.path}", file=sys.stderr)
        return 2
    root = args.path if os.path.isdir(args.path) else os.path.dirname(args.path) or "."
    findings = []
    for path in iter_test_files(args.path):
        findings.extend(check_file(path, root))
    order = {"Low": 0, "Medium": 1, "High": 2}
    findings.sort(key=lambda f: (-order[f["severity"]], f["file"], f["line"]))
    if args.format == "json":
        print(json.dumps({"target": args.path, "count": len(findings), "findings": findings}, ensure_ascii=False, indent=2))
    else:
        print(f"# pytest 测试质量线索（共 {len(findings)} 条，均需人工核实）\n")
        if not findings:
            print("未命中预设规则；仍建议人工检查用例是否覆盖边界与异常路径。")
        for f in findings:
            print(f"- [{f['severity']}] {f['file']}:{f['line']} `{f['rule']}` — {f['message']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
