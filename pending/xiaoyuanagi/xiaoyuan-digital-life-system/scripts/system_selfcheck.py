#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小袁数字生命系统（全系统版）只读自检。

不写文件、不调用外网、不读取私钥。用于确认 Skill 包内控制面完整可导入，
并读取门禁 JSON 的口径。完整运行仍以 D:\\小袁数字生命1231 为准。
"""
from __future__ import annotations

import importlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNTIME = ROOT / "runtime"
sys.path.insert(0, str(RUNTIME))

CORE_MODULES = [
    "xiaoyuan_brain.weishi",
    "xiaoyuan_brain.hetu_luoshu",
    "xiaoyuan_brain.wanwu_field",
    "xiaoyuan_brain.yujia",
    "xiaoyuan_brain.governance",
    "xiaoyuan_brain.evolution",
    "xiaoyuan_brain.local_brain",
    "xiaoyuan_brain.system_orchestrator",
    "xiaoyuan_brain.flex_runtime",
    "xiaoyuan_brain.local_openbook_tool",
    "xiaoyuan_brain.chat_agent",
]


def main() -> int:
    out = {
        "package": "xiaoyuan-digital-life-system",
        "root": str(ROOT),
        "checks": {},
        "imports": {},
        "status": None,
    }

    manifest_path = ROOT / "SYSTEM_MANIFEST.json"
    out["checks"]["manifest_present"] = manifest_path.exists()
    out["checks"]["offline_sandbox_present"] = (ROOT / "scripts" / "offline_sandbox.py").exists()
    out["checks"]["newbie_quickstart_present"] = (ROOT / "QUICKSTART_FOR_NEWBIES.md").exists()
    out["checks"]["glossary_present"] = (ROOT / "references" / "PHILOSOPHY_TO_ENGINEERING_GLOSSARY.md").exists()
    out["checks"]["cloud_consent_tool_present"] = (ROOT / "scripts" / "cloud_consent.py").exists()
    runtime_cfg_path = RUNTIME / "config" / "runtime.json"
    allow_cloud_default = None
    if runtime_cfg_path.exists():
        try:
            runtime_cfg = json.loads(runtime_cfg_path.read_text(encoding="utf-8"))
            allow_cloud_default = (runtime_cfg.get("modes") or {}).get("allow_cloud")
        except Exception:  # noqa: BLE001 - keep selfcheck read-only and explicit
            allow_cloud_default = None
    out["checks"]["runtime_config_present"] = runtime_cfg_path.exists()
    out["checks"]["allow_cloud_default_false"] = allow_cloud_default is False
    out["privacy_default"] = {"allow_cloud": allow_cloud_default}
    try:
        import xiaoyuan_brain.cerebrum_tool as _cerebrum_guard
        guard_status = _cerebrum_guard.cloud_access_status([{"role": "user", "content": "hello"}])
        out["privacy_default"]["cloud_guard"] = guard_status
        out["checks"]["cloud_guard_default_deny"] = bool(
            guard_status.get("allowed") is False
            and "allow_cloud_false" in (guard_status.get("reasons") or [])
        )
    except Exception as exc:  # noqa: BLE001 - keep selfcheck read-only and explicit
        out["privacy_default"]["cloud_guard_error"] = f"{type(exc).__name__}: {exc}"
        out["checks"]["cloud_guard_default_deny"] = False
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        out["manifest"] = {
            "package_version": manifest.get("listing_version"),
            "source_snapshot": manifest.get("source_snapshot", {}).get("version"),
            "included_files": manifest.get("bundle", {}).get("included_files"),
            "includes_weights": manifest.get("bundle", {}).get("includes_weights"),
            "official_boundary": manifest.get("official_boundary"),
        }

    modules = list((RUNTIME / "xiaoyuan_brain").glob("*.py"))
    tests = list((RUNTIME / "tests").glob("test_*.py"))
    out["checks"]["runtime_modules_61"] = len(modules) == 61
    out["checks"]["tests_88"] = len(tests) == 88
    out["counts"] = {"runtime_modules": len(modules), "tests": len(tests)}

    for name in CORE_MODULES:
        try:
            importlib.import_module(name)
            out["imports"][name] = "OK"
        except Exception as exc:  # noqa: BLE001 - report exact import error
            out["imports"][name] = f"FAIL: {type(exc).__name__}: {exc}"

    try:
        proc = subprocess.run(
            [sys.executable, "run_digital_life.py", "status", "--json"],
            cwd=str(RUNTIME),
            capture_output=True,
            text=True,
            timeout=60,
        )
        out["checks"]["status_exit_zero"] = proc.returncode == 0
        try:
            data = json.loads(proc.stdout)
            out["status"] = {
                "version": data.get("version"),
                "G_in": data.get("G_in"),
                "G_out": data.get("G_out"),
                "functional_life_candidate": data.get("functional_life_candidate"),
                "failed_items": data.get("failed_items"),
                "evidence_missing_on_disk": data.get("evidence_missing_on_disk"),
            }
        except Exception as exc:  # noqa: BLE001
            out["status"] = {"parse_error": f"{type(exc).__name__}: {exc}", "stdout_tail": proc.stdout[-500:]}
    except Exception as exc:  # noqa: BLE001
        out["checks"]["status_exit_zero"] = False
        out["status"] = {"exception": f"{type(exc).__name__}: {exc}"}

    out["ok"] = bool(
        out["checks"].get("manifest_present")
        and out["checks"].get("offline_sandbox_present")
        and out["checks"].get("newbie_quickstart_present")
        and out["checks"].get("glossary_present")
        and out["checks"].get("cloud_consent_tool_present")
        and out["checks"].get("runtime_config_present")
        and out["checks"].get("allow_cloud_default_false")
        and out["checks"].get("cloud_guard_default_deny")
        and out["checks"].get("runtime_modules_61")
        and out["checks"].get("tests_88")
        and all(v == "OK" for v in out["imports"].values())
        and out["checks"].get("status_exit_zero")
    )
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0 if out["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
