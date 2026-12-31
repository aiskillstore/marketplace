"""Shared command-line language selection for the four application tools."""
import argparse
from pathlib import Path

_language = "zh"


def tr(zh, en):
    """Choose a UI string or a schema label. Never translate user input."""
    return en if _language == "en" else zh


def configure(*, tracker=False):
    """Choose the language before building localized help or reading tables."""
    global _language
    probe = argparse.ArgumentParser(add_help=False, allow_abbrev=False)
    probe.add_argument("--lang", choices=("zh", "en"), action="append")
    if tracker:
        for flag in ("--name", "--track", "--tz"):
            probe.add_argument(flag)
        probe.add_argument("command", nargs="?")
        probe.add_argument("root", nargs="?", type=Path)
    options, _ = probe.parse_known_args()
    requested = set(options.lang or [])
    if len(requested) > 1:
        probe.error("只能选一种语言 / Choose one language")
    _language = next(iter(requested), "zh")
    if not tracker or options.command not in {"add", "steps", "board"} or not options.root:
        return

    # Existing workspaces have one durable schema, including pre-bilingual ones.
    layouts = {"zh": "设置.json", "en": "settings.json"}
    present = [key for key, name in layouts.items() if (options.root / name).is_file()]
    if len(present) > 1:
        probe.error(tr("同一目录存在两种语言的配置，请分开管理",
                       "Two language layouts found in one folder. Keep them separate."))
    if present:
        if requested and _language != present[0]:
            probe.error(tr("语言与现有档案不一致。去掉 --lang 以沿用原档案。",
                           "Workspace language differs. Omit --lang to reuse its layout."))
        _language = present[0]


class Parser(argparse.ArgumentParser):
    """Show --lang on the top-level command and on each subcommand."""

    def __init__(self, *args, **kwargs):
        kwargs.setdefault("allow_abbrev", False)
        kwargs.setdefault("add_help", False)
        super().__init__(*args, **kwargs)
        self.add_argument("-h", "--help", action="help",
                          help=tr("显示帮助并退出", "Show help and exit"))
        self.add_argument("--lang", choices=("zh", "en"),
                          help=tr("输出语言，已有档案自动识别", "Output language, autodetected for existing workspaces"))
