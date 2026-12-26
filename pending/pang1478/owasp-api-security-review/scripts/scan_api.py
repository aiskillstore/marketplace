#!/usr/bin/env python3
"""只读静态线索扫描器：为 API 安全审查提供待核实的位置列表。

零第三方依赖、不联网、不写文件、不执行被扫描代码。
所有命中均为“线索”，必须由审查者打开上下文人工确认。
"""
import argparse
import json
import os
import re
import sys

EXTENSIONS = {".py", ".js", ".jsx", ".ts", ".tsx", ".java", ".go", ".rb", ".php", ".cs", ".yaml", ".yml", ".json"}
SKIP_DIRS = {".git", "node_modules", "vendor", "__pycache__", "dist", "build", ".venv", "venv", "target"}

# (规则ID, 严重度, 说明, 正则, 适用扩展名或 None)
RULES = [
    ("SECRET-HARDCODE", "High", "疑似硬编码密钥/令牌", re.compile(r"(?i)\b(api[_-]?key|secret[_-]?key|access[_-]?token|password)\s*[:=]\s*['\"][A-Za-z0-9_\-]{12,}['\"]"), None),
    ("SQL-CONCAT", "Critical", "疑似 SQL 字符串拼接", re.compile(r"(?i)(select|insert|update|delete)\b[^;\n]{0,120}(\+\s*\w+|\{\s*\w+\s*\}|%\s*s|\$\{)"), {".py", ".js", ".ts", ".java", ".go", ".rb", ".php", ".cs"}),
    ("TLS-VERIFY-OFF", "High", "疑似关闭 TLS 证书校验", re.compile(r"(?i)(verify\s*=\s*False|rejectUnauthorized\s*:\s*false|InsecureSkipVerify\s*:\s*true|check_hostname\s*=\s*False)"), None),
    ("CORS-WILDCARD", "Medium", "通配符 CORS 来源", re.compile(r"(?i)(Access-Control-Allow-Origin['\"]?\s*[:=]\s*['\"]\*|allow_origins\s*=\s*\[\s*['\"]\*['\"]|origin\s*:\s*['\"]\*['\"])"), None),
    ("CORS-CREDENTIALS", "High", "CORS 通配符与凭据同时出现（需核查同文件）", re.compile(r"(?i)(allow_credentials\s*=\s*True|credentials\s*:\s*true|Access-Control-Allow-Credentials['\"]?\s*[:=]\s*['\"]true)"), None),
    ("JWT-NO-VERIFY", "Critical", "疑似跳过 JWT 签名校验", re.compile(r"(?i)(jwt\.decode\([^)]*options\s*=\s*\{[^}]*verify_signature\s*:\s*False|verify\s*[:=]\s*False|algorithms\s*=\s*\[\s*['\"]none['\"])"), None),
    ("UNSAFE-DESERIALIZE", "Critical", "疑似不安全反序列化", re.compile(r"\b(pickle\.loads|yaml\.load\(|unserialize\(|ObjectInputStream|eval\(|marshal\.loads)\b"), None),
    ("SHELL-TRUE", "High", "疑似命令注入面（shell=True / exec）", re.compile(r"(?i)(shell\s*=\s*True|os\.system\(|child_process\.exec\(|Runtime\.getRuntime\(\)\.exec\()"), None),
    ("PATH-CONCAT", "High", "疑似用户输入参与文件路径拼接", re.compile(r"(?i)(open|readFile|sendFile|filepath\.Join)\s*\([^)]*(request\.args|req\.params|req\.query|request\.GET|params\[|body\.)"), None),
    ("DEBUG-EXPOSE", "Medium", "疑似生产开启调试模式", re.compile(r"(?i)(debug\s*=\s*True|NODE_ENV\s*=\s*['\"]development|app\.use\(errorhandler)"), None),
    ("NO-RATE-LIMIT", "Low", "发现敏感路由但同文件未见限流线索（需人工确认网关层）", re.compile(r"(?i)(@app\.(post|get|delete)|router\.(post|get|delete)|@PostMapping|@GetMapping)"), None),
]

SENSITIVE_HINTS = re.compile(r"(?i)(login|auth|token|password|reset|upload|payment|order|export|admin|user/\w*id)")


def iter_files(root):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS and not d.startswith("."))
        for name in sorted(filenames):
            ext = os.path.splitext(name)[1].lower()
            if ext in EXTENSIONS:
                yield os.path.join(dirpath, name)


def main():
    ap = argparse.ArgumentParser(description="API 安全审查静态线索扫描器（只读）")
    ap.add_argument("path", help="要扫描的目录或文件")
    ap.add_argument("--format", choices=["markdown", "json"], default="markdown")
    ap.add_argument("--min-severity", choices=["Low", "Medium", "High", "Critical"], default="Low")
    args = ap.parse_args()
    target = args.path
    root = target if os.path.isdir(target) else os.path.dirname(target) or "."
    files = iter_files(root) if os.path.isdir(root) else [target]
    order = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}
    all_findings = []
    for path in files:
        # 逐文件扫描，保持相对路径简洁
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            lines = fh.readlines()
        rel = os.path.relpath(path, root)
        has_cors_cred = any("CORS-CREDENTIALS" == r[0] and r[3].search(l) for l in lines for r in RULES)
        for lineno, line in enumerate(lines, 1):
            stripped = line.strip()
            if stripped.startswith("#") or stripped.startswith("//") or stripped.startswith("*"):
                continue
            for rid, severity, title, pattern, exts in RULES:
                if exts and os.path.splitext(path)[1].lower() not in exts:
                    continue
                if rid == "NO-RATE-LIMIT" and not SENSITIVE_HINTS.search(line):
                    continue
                if pattern.search(line):
                    note = ""
                    if rid == "CORS-WILDCARD" and has_cors_cred:
                        note = "同文件同时出现凭据配置，重点核查通配符来源是否可携带凭据"
                    if rid == "NO-RATE-LIMIT":
                        note = "仅提示检查网关/中间件限流，不等于漏洞"
                    all_findings.append({"rule": rid, "severity": severity, "file": rel,
                                         "line": lineno, "title": title, "snippet": stripped[:160], "note": note})
    all_findings = [f for f in all_findings if order[f["severity"]] >= order[args.min_severity]]
    all_findings.sort(key=lambda f: (-order[f["severity"]], f["file"], f["line"]))
    if args.format == "json":
        print(json.dumps({"target": target, "count": len(all_findings), "findings": all_findings}, ensure_ascii=False, indent=2))
    else:
        print(f"# API 安全静态线索（共 {len(all_findings)} 条，均需人工核实）\n")
        if not all_findings:
            print("未命中预设规则；这不代表无风险，仍需按 OWASP API Top 10 人工审查授权与对象归属。")
        for f in all_findings:
            print(f"- [{f['severity']}] {f['file']}:{f['line']} `{f['rule']}` {f['title']}")
            print(f"  - 代码：`{f['snippet']}`")
            if f["note"]:
                print(f"  - 提示：{f['note']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
