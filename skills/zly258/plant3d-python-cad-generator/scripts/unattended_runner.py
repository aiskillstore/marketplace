# -*- coding: utf-8 -*-
"""Isolated native Plant 3D batch testing of operator-reviewed scripts.

Never change trust policy, attach to an existing CAD session, or dismiss
security/save prompts. CAD must already have a legitimately installed plugin.
"""

import argparse
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from typing import Any, Dict, Optional

try:
    from .modal_watchdog import ModalWatchdog
except ImportError:
    from modal_watchdog import ModalWatchdog


def find_repo_root():
    # Known layouts only; no search through cwd, input folders or ancestors.
    here = Path(__file__).resolve()
    for parent in (here.parents[2], here.parents[3] if len(here.parents) > 3 else here.parents[2]):
        if (parent / "plant3d_manifold" / "__init__.py").is_file() and (parent / "P3dPyPad.sln").is_file():
            return str(parent)
    return None


REPO_ROOT = find_repo_root()


def _plant3d_version_from_path(path: str) -> int:
    """从 acad.exe 路径中提取 AutoCAD 年份（如 'AutoCAD 2026' -> 2026），失败返回 0。"""
    import re
    m = re.search(r"AutoCAD\s+(20\d{2})", path)
    return int(m.group(1)) if m else 0


def find_autocad_plant3d_exe() -> Optional[str]:
    """探测本机安装的 AutoCAD Plant 3D 主程序路径 (acad.exe)。

    真机验收优先使用**最高版本**的 Plant 3D（内核最新、对脚本兼容性最好），
    候选按年份降序，显式程序路径需要单独核对哈希。
    """
    # Default only to installed Autodesk locations. Explicit overrides are checked in the runner.

    candidates = []
    for year in range(2027, 2018, -1):  # 高版本优先：2027 → 2019
        candidates.append(rf"C:\Program Files\Autodesk\AutoCAD {year}\acad.exe")
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def _running_cad():
    """Fail closed on process-enumeration errors; no COM attachment."""
    raw = subprocess.check_output(["tasklist", "/FI", "IMAGENAME eq acad.exe", "/FO", "CSV", "/NH"],
                                  text=True, encoding="mbcs", errors="replace")
    return [row[1] for row in csv.reader(raw.splitlines()) if len(row) >= 2 and row[0].lower() == "acad.exe"]


def _checked_plugin(dll_path, expected_sha256):
    if not dll_path:
        return None  # rely on the normally installed/approved plugin
    path = Path(dll_path).resolve(strict=True)
    if path.suffix.lower() != ".dll" or not path.is_file():
        raise ValueError("Expected a reviewed plugin DLL")
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    if not expected_sha256 or actual != expected_sha256.lower():
        raise ValueError("Explicit DLL requires its independently reviewed SHA256")
    if any(c in str(path) for c in ('"', '\n', '\r')):
        raise ValueError("Invalid CAD script path")
    return path


def _write_batch_script(path, plugin=None, close_after=False):
    # Paths for input/output are inherited environment values, not LISP source.
    lines = []
    if plugin is not None:
        lines.append('(command "_.NETLOAD" "' + plugin.as_posix() + '")')
    lines.append("PYBATCH_RUN")
    if close_after:
        lines.append("_.QUIT")  # normal CAD save prompts remain active
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def run_unattended_test(
    scripts_dir: Optional[str] = None,
    output_dir: Optional[str] = None,
    close_after: bool = False,
    timeout_seconds: int = 600,
    show_cad_window: bool = True,
    verbose: bool = True,
    force_new_instance: bool = False,
    reviewed_scripts: bool = False,
    plugin_dll: Optional[str] = None,
    plugin_sha256: Optional[str] = None,
    cad_exe_sha256: Optional[str] = None,
) -> Dict[str, Any]:
    """Run in a new, isolated CAD instance; never alter or close active sessions.

    force_new_instance is retained for callers; isolation is now unconditional.
    reviewed_scripts is an explicit operator assertion, not a sandbox.
    """
    if not reviewed_scripts:
        raise ValueError("Review all input Python and dependencies before running; explicit approval required")
    if os.name != "nt":
        raise RuntimeError("Native Plant 3D testing requires Windows")
    if not scripts_dir and not REPO_ROOT:
        raise ValueError("Specify scripts_dir outside the repository")
    source = Path(scripts_dir or Path(REPO_ROOT) / "pyscripts" / "custom_scripts").resolve(strict=True)
    if not source.is_dir():
        raise ValueError("Expected a script directory")
    if not output_dir and not REPO_ROOT:
        raise ValueError("Specify output_dir outside the repository")
    destination = Path(output_dir or Path(REPO_ROOT) / "test_output").resolve()
    if destination == source or source in destination.parents:
        raise ValueError("Use an output directory outside the script directory")
    override = os.environ.get("CAD_EXE_PATH")
    if override:
        executable = Path(override).resolve(strict=True)
        if executable.name.lower() != "acad.exe" or not cad_exe_sha256 or hashlib.sha256(executable.read_bytes()).hexdigest() != cad_exe_sha256.lower():
            raise ValueError("CAD_EXE_PATH needs an independently verified acad.exe SHA256")
        acad_exe = str(executable)
    else:
        acad_exe = find_autocad_plant3d_exe()
    if not acad_exe:
        raise RuntimeError("AutoCAD Plant 3D not found")
    existing = _running_cad()
    if existing:
        raise RuntimeError(f"CAD is already running (PID {existing}); save and close it manually before using this isolated runner")
    # Environment overrides alone cannot select an unreviewed DLL.
    plugin = _checked_plugin(plugin_dll or os.environ.get("P3D_DLL_PATH"), plugin_sha256)
    destination.mkdir(parents=True, exist_ok=True)
    flag_path, json_path = destination / "unattended_done.flag", destination / "batch_report.json"
    scr_path = destination / "unattended_batch.scr"
    if any(p.exists() or p.is_symlink() for p in (flag_path, json_path, scr_path)):
        raise FileExistsError("Existing batch artifacts: choose a fresh output directory")
    _write_batch_script(scr_path, plugin, close_after)
    env = os.environ.copy()
    env.update(P3D_BATCH_SRC=str(source), P3D_BATCH_OUT=str(destination))
    watchdog = ModalWatchdog(verbose=verbose)
    proc = None
    try:
        proc = subprocess.Popen([acad_exe, "/product", "PLNT3D", "/b", str(scr_path)], env=env)
        watchdog.add_target_pid(proc.pid)
        watchdog.start()
        if verbose:
            print(f"Native test launched (PID {proc.pid}); handle any CAD prompts manually.")
        deadline = time.monotonic() + timeout_seconds
        while time.monotonic() < deadline:
            if flag_path.is_file() and json_path.is_file():
                break
            if proc.poll() is not None:
                raise RuntimeError("CAD exited before completing the report")
            time.sleep(1)
        else:
            raise TimeoutError(f"CAD batch incomplete; dialog: {watchdog.last_dialog!r}. CAD remains open for inspection.")
        report = json.loads(json_path.read_text(encoding="utf-8-sig"))
        total, success, failed = (int(report[k]) for k in ("total", "success", "failed"))
        results = report.get("results")
        if total <= 0 or success < 0 or failed < 0 or total != success + failed or not isinstance(results, list) or len(results) != total:
            raise ValueError("Missing or inconsistent native batch results")
        return {"ok": failed == 0, "total": total, "success_count": success,
                "fail_count": failed, "duration_seconds": report.get("duration_seconds", 0),
                "plant3d_exe": acad_exe, "plant3d_version": _plant3d_version_from_path(acad_exe),
                "report_json": str(json_path), "results": results,
                "failures": [r for r in results if not r.get("success")]}
    finally:
        watchdog.stop()
        # Never force-close or mark unsaved drawings as saved, on success or timeout.
        if proc is not None and close_after and proc.poll() is None:
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                if verbose:
                    print("CAD may require manual confirmation of a normal quit/save prompt.")


def main():
    parser = argparse.ArgumentParser(description="Isolated Plant 3D native batch runner")
    parser.add_argument("--scripts-dir", "-s")
    parser.add_argument("--output-dir", "-o")
    parser.add_argument("--close-after", action="store_true", help="Request normal QUIT; any save prompt remains for the operator")
    parser.add_argument("--timeout", type=int, default=600)
    parser.add_argument("--force-new-instance", action="store_true", help="Compatibility option: always uses a new instance")
    parser.add_argument("--reviewed-scripts", action="store_true", help="Confirm operator has reviewed all selected Python and dependencies")
    parser.add_argument("--plugin-dll", help="Optional explicitly reviewed DLL; installed plugin used by default")
    parser.add_argument("--plugin-sha256", help="Independently verified SHA256 of explicit DLL")
    parser.add_argument("--cad-exe-sha256", help="Independently verified hash for CAD_EXE_PATH override")
    args = parser.parse_args()
    try:
        result = run_unattended_test(args.scripts_dir, args.output_dir, args.close_after, args.timeout,
                                     force_new_instance=args.force_new_instance, reviewed_scripts=args.reviewed_scripts,
                                     plugin_dll=args.plugin_dll, plugin_sha256=args.plugin_sha256, cad_exe_sha256=args.cad_exe_sha256)
        print(json.dumps(result, ensure_ascii=False))
        return 0 if result["ok"] else 1
    except Exception as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
