"""用 Pierre Diffs 生成离线审阅报告。"""

from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import tempfile
import webbrowser

from review_node import resolve_node


PACKAGE = Path(__file__).resolve().parents[1] / "assets" / "pierre-diffs"


def resolve_executable() -> str:
    """
    检查 Pierre Diffs 安装及运行环境，返回渲染用的 Node.js 路径。
    """
    dependencies = ("@pierre/diffs", "@pierre/theming", "@pierre/trees", "esbuild")
    if any(not (PACKAGE / "node_modules" / name / "package.json").is_file() for name in dependencies):
        raise FileNotFoundError(f'Install Pierre Diffs with npm ci --ignore-scripts --prefix "{PACKAGE}".')
    return resolve_node((22, 0))


def open_comparison(
    node: str,
    patch: bytes,
    language: str = "en",
    title: str = "",
    *,
    original_path: Path | None = None,
    directory: bool = False,
    full_patch: bytes | None = None,
    limit_full_files: bool = False,
) -> dict:
    """
    生成并打开离线报告，返回报告路径。original_path 是原项目位置。
    full_patch 提供可选的完整上下文。limit_full_files 为真时，按报告字节数选择要嵌入的文件。
    """

    # 新增、删除或改名的目标在项目中可能暂时不存在。绝对化时保留项目里的符号链接路径。
    source_location = None
    if original_path is not None:
        original = Path(os.path.abspath(original_path.expanduser()))
        if original.exists() and original.is_dir() != directory:
            raise ValueError("--original-path must match the file or directory type of the snapshots.")
        source_location = {
            "path": os.path.join(original, "") if directory else str(original),
            "separator": os.sep if directory else None,
        }

    command = [node, str(PACKAGE / "render-pierre.mjs"), language, title, json.dumps(source_location)]
    render_input = patch
    if full_patch is not None:
        command.append("--auto-full-files" if limit_full_files else "--full-files")
        render_input = json.dumps(
            {"patch": patch.decode("utf-8", errors="replace"), "fullPatch": full_patch.decode("utf-8", errors="replace")},
            ensure_ascii=False,
        ).encode("utf-8")

    # 在写文件前确认渲染成功，避免留下不完整报告。
    result = subprocess.run(
        command,
        input=render_input,
        capture_output=True,
        check=False,
    )
    if result.returncode != 0:
        message = result.stderr.decode("utf-8", errors="replace").strip()
        raise ValueError(message or f"Pierre Diffs could not render the patch ({result.returncode}).")

    # 浏览器关闭后报告仍可重新打开，因此保留文件并返回其位置。
    with tempfile.NamedTemporaryFile(prefix="diff-review-", suffix=".html", delete=False) as report:
        report.write(result.stdout)
    path = Path(report.name)
    opened = webbrowser.open(path.as_uri())
    return {"status": "launched" if opened else "generated", "report": str(path)}
