"""将一对本地文件或目录交给 Beyond Compare 审阅。"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess


def resolve_executable(explicit_path: Path | None) -> str:
    """返回 Beyond Compare 的可执行路径。显式路径优先。"""
    if explicit_path is not None:
        resolved = explicit_path.expanduser().resolve(strict=True)
        if not resolved.is_file():
            raise ValueError(f"Not an executable file: {resolved}")
        return str(resolved)

    executable_name = "BCompare.exe" if os.name == "nt" else "bcompare"
    executable = shutil.which(executable_name)
    if executable:
        return executable

    if os.name == "nt":
        install_roots = [
            Path(os.environ[name])
            for name in ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)")
            if name in os.environ
        ]
        local_app_data = os.environ.get("LOCALAPPDATA")
        if local_app_data:
            install_roots.append(Path(local_app_data) / "Programs")

        for version in (5, 4):
            for root in install_roots:
                candidate = root / f"Beyond Compare {version}" / executable_name
                if candidate.is_file():
                    return str(candidate)

    raise FileNotFoundError(
        "Beyond Compare was not found. Pass its executable path with --executable."
    )


def open_comparison(executable: str, before: Path, proposed: Path, title: str = "") -> subprocess.Popen:
    """
    打开左右快照并返回启动进程。非空标题显示在对比窗口，左右仍标为 Before 和 After。
    """
    option_prefix = "/" if os.name == "nt" else "-"
    command = [executable]
    if before.is_dir():
        command.append(f"{option_prefix}expandall")
    if title:
        # Windows 版会把转义直双引号的反斜杠显示出来，用全角引号保留可见标点。
        if os.name == "nt":
            title = title.replace('"', "＂")
        command.extend((f"{option_prefix}title1={title} - Before", f"{option_prefix}title2=After"))
    command.extend((str(before), str(proposed)))
    return subprocess.Popen(
        command,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def main() -> None:
    """启动指定的对比会话，输出用于核验的左右路径和启动进程 ID。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path, help="左侧的基线文件或目录")
    parser.add_argument("proposed", type=Path, metavar="after", help="右侧的文件或目录")
    parser.add_argument("--executable", type=Path, help="Beyond Compare 的可执行路径")
    parser.add_argument("--title", default="", help="显示在对比窗口的审阅标题")
    args = parser.parse_args()

    try:
        # 验证左右路径配对，再定位查看器。
        before = args.before.expanduser().resolve(strict=True)
        proposed = args.proposed.expanduser().resolve(strict=True)
        comparing_folders = before.is_dir() and proposed.is_dir()
        comparing_files = before.is_file() and proposed.is_file()
        if before == proposed:
            raise ValueError("Before and After must be different paths.")
        if not (comparing_folders or comparing_files):
            raise ValueError("Supply either two files or two directories.")
        title = " ".join(args.title.split())
        process = open_comparison(resolve_executable(args.executable), before, proposed, title)
    except (OSError, ValueError) as error:
        parser.error(str(error))

    print(json.dumps({"pid": process.pid, "before": str(before), "proposed": str(proposed)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
