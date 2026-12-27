"""Smoke-test a local PyPI wheel outside the source tree using a disposable venv."""
import hashlib
import json
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import venv
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def check_wheel(wheel):
    server = json.loads((ROOT / "server.json").read_text(encoding="utf-8"))
    with zipfile.ZipFile(wheel) as archive:
        for name in ("cli.py", "host.py", "install.py", "mcp_server.py", "README.md", "SKILL.md"):
            if archive.read(f"hongyan_mcp/{name}") != (ROOT / name).read_bytes():
                raise AssertionError(f"Wheel contents differ from source: {name}")

    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        home = root / "home"
        venv.create(root / "venv", with_pip=True)
        scripts = root / "venv" / ("Scripts" if os.name == "nt" else "bin")

        def run(command, *args, stdin=None):
            binary = scripts / (command + (".exe" if os.name == "nt" else ""))
            return subprocess.run(
                [str(binary), *args], cwd=root, input=stdin, text=True, stdout=subprocess.PIPE,
                env={**os.environ, "HOME": str(home), "USERPROFILE": str(home), "PYTHONPATH": "",
                     "PYTHONUTF8": "1", "HONGYAN_AGENT_DIR": str(root / "runtime")},
                check=True, timeout=60,
            ).stdout

        run("python", "-I", "-m", "pip", "--isolated", "install", "--no-index", "--no-deps", str(wheel))
        expected_skill = hashlib.sha256((ROOT / "SKILL.md").read_bytes()).hexdigest()
        for client in ("codex", "workbuddy", "dsh", "trae-cn", None):
            options = ("--clients", client, "--with-mcp") if client else ("--bridge-only",)
            plan = json.loads(run("hongyan-install", "--home", str(home), "--extension-id", "a" * 32,
                                  "--browser", "chrome", *options, "--dry-run"))
            if not plan["dryRun"] or plan["packageComparison"]["skillSha256"] != expected_skill:
                raise AssertionError(f"Failed to locate the packaged skill for {client or 'bridge only'}")
            if client and plan["clients"] != [client]:
                raise AssertionError(f"Unexpected clients for {client}: {plan['clients']}")
            if not client and plan.get("clients"):
                raise AssertionError("A bridge-only install must not configure other clients")
        if json.loads(run("hongyan", "preflight", "--goal", "content_search", "--platform", "youtube"))["platform"] != "youtube":
            raise AssertionError("CLI preflight failed")
        messages = (
            '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}\n'
            '{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n'
        )
        for command in (("hongyan-mcp",), ("python", "-I", "-m", "mcp_server"), ("hongyan", "mcp")):
            init, tools = map(json.loads, run(*command, stdin=messages).splitlines())
            if init["result"]["serverInfo"]["version"] != server["version"] or len(tools["result"]["tools"]) != 12:
                raise AssertionError(f"MCP entry point failed: {command}")
            profile = next(t for t in tools["result"]["tools"] if t["name"] == "hongyan_author_overview")
            props = profile["inputSchema"]["properties"]
            if props["sort"]["enum"] != ["latest", "page", "top"] or "profileRunDir" not in props:
                raise AssertionError(f"Profile selection missing from {command}")
        print("Wheel installer, CLI, three MCP entry points and profile selection passed.")


if __name__ == "__main__":
    check_wheel(Path(sys.argv[1]).resolve(strict=True))
