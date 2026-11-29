"""通过本机 VS Code 打开文件或一批快照的原生 Diff。"""

from __future__ import annotations

import filecmp
import json
import os
import plistlib
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import mkdtemp
import time

if os.name == "nt":
    import _winapi
    import ctypes
    from ctypes import wintypes


def resolve_executable(explicit_path: Path | None) -> str:
    """
    查找本机可用于审阅的 VS Code 应用本体。
    """
    if explicit_path is not None:
        executable = explicit_path.expanduser().resolve(strict=True)
        if not executable.is_file() or (os.name == "nt" and executable.suffix.lower() != ".exe"):
            raise ValueError(f"Not a VS Code executable: {executable}")
        return resolve_native_executable(str(executable))

    if os.name == "nt":
        executable = shutil.which("Code.exe")
        if executable:
            return resolve_native_executable(executable)

        # Windows 的 code.cmd 通常与可执行文件位于同一安装目录。
        cli = shutil.which("code.cmd")
        if cli:
            executable = Path(cli).resolve().parent.parent / "Code.exe"
            if executable.is_file():
                return resolve_native_executable(str(executable))

        roots = [
            Path(os.environ[name])
            for name in ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)")
            if name in os.environ
        ]
        local_app_data = os.environ.get("LOCALAPPDATA")
        if local_app_data:
            roots.append(Path(local_app_data) / "Programs")
        for root in roots:
            executable = root / "Microsoft VS Code" / "Code.exe"
            if executable.is_file():
                return resolve_native_executable(str(executable))
    else:
        executable = shutil.which("code")
        if executable:
            return resolve_native_executable(executable)

    raise FileNotFoundError("VS Code was not found. Pass its executable path with --executable.")


def resolve_native_executable(executable: str) -> str:
    """
    获取能直接接收审阅窗口关闭标记的 VS Code 应用本体。
    """
    ensure_supported_installation(executable)
    executable_path = Path(executable).resolve(strict=True)
    if os.name == "nt":
        return str(executable_path)

    # POSIX 安装的 code 命令通常通过 bin 下的脚本启动应用。
    with executable_path.open("rb") as executable_file:
        is_script = executable_file.read(2) == b"#!"
    if is_script and executable_path.parent.name == "bin":
        app_root = executable_path.parent.parent
        if sys.platform == "darwin":
            contents = app_root.parent.parent
            info = plistlib.loads((contents / "Info.plist").read_bytes())
            executable_path = contents / "MacOS" / info["CFBundleExecutable"]
        else:
            executable_path = app_root / executable_path.name

    if not executable_path.is_file():
        raise FileNotFoundError(
            "The native VS Code executable was not found. Pass its path with --executable."
        )
    return str(executable_path)


def launch_review(launch_dir: Path, command: list[str]) -> int:
    """
    启动审阅的后台等待进程，返回实际查看器的进程 ID。
    """
    helper = subprocess.Popen(
        [sys.executable, "-B", str(Path(__file__).resolve()), str(launch_dir), *command],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        start_new_session=os.name != "nt",
    )
    with helper.stdout:
        reply = helper.stdout.readline()
    if not reply:
        raise OSError("The VS Code review helper exited before launching the viewer.")
    result = json.loads(reply)
    if "error" in result:
        raise OSError(result["error"])
    return result["pid"]


def remove_review_files(launch_dir: Path) -> None:
    """
    回收当前审阅生成的临时文件
    """
    extension_dir = launch_dir / "extension"
    for name in ("extension.js", "package.json", "review.json", "result.json"):
        (extension_dir / name).unlink(missing_ok=True)
    extension_dir.rmdir()
    (launch_dir / "review.code-workspace").unlink(missing_ok=True)
    (launch_dir / "window.wait").unlink(missing_ok=True)
    launch_dir.rmdir()


def open_windows_review_host(status_file: Path, executable: Path) -> int | None:
    """
    获取与审阅查看器匹配的 Windows 主进程句柄，由调用方关闭。
    """
    # 扩展打开标签页后才报告主进程 PID，读取时状态文件可能还未写完。
    try:
        host_pid = json.loads(status_file.read_text(encoding="utf-8")).get("host_pid")
    except (FileNotFoundError, json.JSONDecodeError):
        return None
    if not isinstance(host_pid, int) or host_pid <= 0:
        return None

    # 查询进程映像路径，确保等待的句柄属于此次审阅使用的可执行文件。
    query_image = ctypes.WinDLL("kernel32").QueryFullProcessImageNameW
    query_image.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    query_image.restype = wintypes.BOOL
    image = ctypes.create_unicode_buffer(32768)
    size = wintypes.DWORD(len(image))
    query_limited_information = 0x1000  # PROCESS_QUERY_LIMITED_INFORMATION
    try:
        handle = _winapi.OpenProcess(_winapi.SYNCHRONIZE | query_limited_information, False, host_pid)
    except OSError:
        return None

    if query_image(handle, 0, image, ctypes.byref(size)) and Path(image.value) == executable:
        return handle
    _winapi.CloseHandle(handle)
    return None


def wait_for_review_window(launch_dir: Path, command: list[str]) -> None:
    """
    启动审阅窗口并在审阅结束后回收本次临时目录。
    """
    # VS Code 转交启动请求时，启动进程可先退出。标记由实际窗口的宿主移除。
    marker = launch_dir / "window.wait"
    try:
        marker.touch()
        process = subprocess.Popen(
            [*command, "--wait", "--waitMarkerFilePath", str(marker)],
            env={**os.environ, "VSCODE_CLI": "1"},
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    except OSError as error:
        print(json.dumps({"error": str(error)}), flush=True)
        return

    # 调用方收到查看器 PID 后即可核验窗口，后台进程继续等待审阅结束。
    print(json.dumps({"pid": process.pid}), flush=True)
    host_handle = None
    status_file = launch_dir / "extension" / "result.json"
    executable = Path(command[0])
    try:
        while marker.exists() and process.poll() in (None, 0):
            # 复用已有 Windows 实例时，额外等待该实例的主进程退出。
            if os.name == "nt" and host_handle is None:
                host_handle = open_windows_review_host(status_file, executable)
            if (
                host_handle is not None and
                _winapi.WaitForSingleObject(host_handle, 0) == _winapi.WAIT_OBJECT_0
            ):
                break
            time.sleep(0.25)
    finally:
        if host_handle is not None:
            _winapi.CloseHandle(host_handle)

    # 快照位于调用方提供的路径，交由调用方管理。
    remove_review_files(launch_dir)


def ensure_supported_installation(executable: str) -> None:
    """
    拒绝通过 Linux Snap 安装的 VS Code 启动审阅。
    """
    if sys.platform != "linux":
        return

    # PATH 中的 Snap 别名指向 snap 程序。显式路径也可能直接指向挂载目录中的应用。
    resolved = Path(executable).resolve()
    snap_launcher = Path("/usr/bin/snap").resolve()
    snap_mounts = (Path("/snap").resolve(), Path("/var/lib/snapd/snap").resolve())
    if (
        resolved == snap_launcher or
        any(resolved == mount or mount in resolved.parents for mount in snap_mounts)
    ):
        raise ValueError(
            "VS Code installed via Linux Snap is unsupported. "
            "Use a non-Snap VS Code installation or choose another viewer."
        )


def open_comparison(executable: str, before: Path, proposed: Path, title: str = "") -> dict[str, int | str]:
    """
    打开对比窗口，返回进程 ID 和结果文件路径。非空标题用作审阅标签页名称。
    """
    compare_directory = before.is_dir()
    if compare_directory:
        # 字符串键保留相对路径的大小写，仅改大小写的文件分列在两侧。
        before_files = {
            path.relative_to(before).as_posix(): path
            for path in before.rglob("*")
            if path.is_file()
        }
        proposed_files = {
            path.relative_to(proposed).as_posix(): path
            for path in proposed.rglob("*")
            if path.is_file()
        }
        pairs = []
        for relative_path in sorted(before_files.keys() | proposed_files.keys()):
            left = before_files.get(relative_path)
            right = proposed_files.get(relative_path)
            if left and right and filecmp.cmp(left, right, shallow=False):
                continue
            pairs.append([str(left) if left else None, str(right) if right else None])
        if not pairs:
            raise ValueError("There are no file differences to open in VS Code.")
    else:
        pairs = [[str(before), str(proposed)]]

    # 直接启动应用本体，确保 VS Code 使用本次审阅的等待标记。
    command = [executable, "--new-window"]

    # 临时工作区限制设置的作用范围。扩展读取文件列表后打开相应的对比。
    launch_dir = Path(mkdtemp(prefix="diff-review-vscode-"))
    workspace_file = launch_dir / "review.code-workspace"
    workspace_file.write_text(
        json.dumps(
            {
                "folders": [],
                "settings": {
                    "diffEditor.renderSideBySide": True,
                    "diffEditor.useInlineViewWhenSpaceIsLimited": False,
                    "diffEditor.ignoreTrimWhitespace": False,
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    assets = Path(__file__).resolve().parent.parent / "assets" / "vscode-review"
    extension_dir = launch_dir / "extension"
    shutil.copytree(assets, extension_dir)
    (extension_dir / "review.json").write_text(
        json.dumps({"directory": compare_directory, "pairs": pairs, "title": title}, ensure_ascii=False),
        encoding="utf-8",
    )
    command.extend((str(workspace_file), f"--extensionDevelopmentPath={extension_dir}"))

    # 启动失败时回收已准备的文件，启动后由后台进程负责回收。
    try:
        pid = launch_review(launch_dir, command)
    except OSError:
        remove_review_files(launch_dir)
        raise
    return {"pid": pid, "status_file": str(extension_dir / "result.json")}


if __name__ == "__main__":
    wait_for_review_window(Path(sys.argv[1]), sys.argv[2:])
