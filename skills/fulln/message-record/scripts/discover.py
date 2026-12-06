"""Find local WeChat tools and candidate exports using names and file metadata."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import stat
import sys
from pathlib import Path

PRODUCT_NAMES = ("wechat", "微信", "weixin", "wx-export")
EXPORT_NAMES = (*PRODUCT_NAMES, "聊天记录", "聊天导出", "chat-export", "chat_export")
COMMANDS = ("wechat", "WechatExporter", "wechatexporter", "wechat-export", "wx-export")
FORMATS = {".txt", ".csv", ".tsv", ".json", ".jsonl", ".html", ".htm"}
SKIP_DIRS = {"node_modules", "__pycache__", "venv"}


def default_roots() -> list[Path]:
    home = Path.home()
    roots = [home / name for name in ("Downloads", "Documents", "Desktop")]
    if sys.platform == "darwin":
        roots.extend([Path("/Applications"), home / "Applications"])
    return roots


def matches(name: str, terms: tuple[str, ...]) -> bool:
    return any(term in name.casefold() for term in terms)


def discover(roots: list[Path], max_depth: int, explicit: bool) -> dict:
    files: dict[str, dict] = {}
    tools: dict[str, str] = {}
    errors: list[str] = []
    roots = [root.expanduser().absolute() for root in roots]

    def on_error(exc: OSError) -> None:
        errors.append(str(exc))

    if not explicit:
        for name in COMMANDS:
            command_path = shutil.which(name)
            if command_path:
                tools[command_path] = name
    for root in roots:
        if root.is_symlink() or not root.is_dir() or root.suffix.casefold() == ".app":
            errors.append(f"未检查目录：{root}")
            continue
        for current, dirs, names in os.walk(root, onerror=on_error, followlinks=False):
            folder = Path(current)
            parts = folder.relative_to(root).parts
            candidate = explicit or any(
                matches(part, EXPORT_NAMES) for part in (root.name, *parts)
            )
            descend = []
            for name in dirs:
                path = folder / name
                if name.startswith(".") or name in SKIP_DIRS or path.is_symlink():
                    continue
                if name.casefold().endswith(".app"):
                    if matches(name, PRODUCT_NAMES):
                        tools[str(path)] = name
                elif len(parts) < max_depth:
                    descend.append(name)
            dirs[:] = descend
            for name in names:
                path = folder / name
                ext = path.suffix.casefold()
                if (
                    name.startswith(".")
                    or ext not in FORMATS
                    or not (candidate or matches(name, EXPORT_NAMES))
                ):
                    continue
                try:
                    meta = path.lstat()
                except OSError as exc:
                    on_error(exc)
                    continue
                if stat.S_ISREG(meta.st_mode):
                    files[str(path)] = {
                        "path": str(path),
                        "format": ext,
                        "size": meta.st_size,
                    }
    return {
        "roots": [str(r) for r in roots],
        "max_depth": max_depth,
        "tools": [{"name": tools[path], "path": path} for path in sorted(tools)],
        "files": [files[path] for path in sorted(files)],
        "errors": errors,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="按名称查找微信及导出工具、按扩展名和大小列出候选文件。"
    )
    parser.add_argument(
        "--root", action="append", type=Path, help="只检查指定的导出目录，可重复"
    )
    parser.add_argument(
        "--max-depth", type=int, default=3, help="子目录查找深度，默认 3"
    )
    args = parser.parse_args(argv)
    if args.max_depth < 0:
        parser.error("深度须为非负整数")
    result = discover(
        args.root or default_roots(), args.max_depth, explicit=bool(args.root)
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
