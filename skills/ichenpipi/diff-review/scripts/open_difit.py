"""在本地浏览器打开 difit 审阅页。"""

from __future__ import annotations

import os
from pathlib import Path
import subprocess
import tempfile

from review_node import resolve_node


PACKAGE = Path(__file__).resolve().parents[1] / "assets" / "difit"
ENTRY = PACKAGE / "node_modules" / "difit" / "dist" / "cli" / "index.js"


def resolve_executable() -> str:
    """
    检查 difit 安装及运行环境，返回启动用的 Node.js 路径。
    """
    if not ENTRY.is_file():
        raise FileNotFoundError(f'Install difit with npm ci --ignore-scripts --prefix "{PACKAGE}".')
    return resolve_node((22, 12))


def open_comparison(node: str, patch: bytes) -> dict:
    """
    将补丁交给 difit，在本机打开浏览器。返回启动进程 ID。
    """

    # 将补丁交给子进程读取。最后一个文件句柄关闭后由系统删除。
    with tempfile.TemporaryFile() as patch_file:
        patch_file.write(patch)
        patch_file.seek(0)
        process = subprocess.Popen(
            [node, str(ENTRY), "--host", "127.0.0.1", "-"],
            stdin=patch_file,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            start_new_session=os.name != "nt",
        )
    return {"status": "launched", "pid": process.pid}
