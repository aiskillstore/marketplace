#!/usr/bin/env python3
"""Install or repair the Hongyan AI Agent Bridge and user-scoped MCP clients."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
from host import (CLIENT_NAMES, DSH_ROW, DSH_SERVER, HOST_NAME, MCP_TOML_SECTION, _inspect_mcp,
                  _recent_mcp_success, client_mcp_targets,
                  dsh_mcp_entry,
                  detected_clients, helper_diagnostics, mcp_client_conflict, mcp_format,
                  mcp_toml_servers, skill_targets, unique_keys)

BROWSERS = ("chrome", "ego", "dia", "edge", "brave", "chromium")
CLIENTS = CLIENT_NAMES
PACKAGE_FILES = ("host.py", "cli.py", "mcp_server.py", "SKILL.md", "README.md")


def extension_id(value):
    if not re.fullmatch(r"[a-p]{32}", value):
        raise argparse.ArgumentTypeError("扩展 ID 必须是 32 位 a-p 小写字母")
    return value


def install_plan(ids, browser, system=None, home=None, env=None, profile_dir=None):
    system = system or sys.platform
    home = Path(home or Path.home())
    env = os.environ if env is None else env

    def user_dir(name, fallback):
        value = env.get(name, "")
        return Path(value) if value.strip() and Path(value).is_absolute() else home / fallback

    if system == "darwin":
        base = home / "Library/Application Support"
        runtime = base / "Hongyan/agent-bridge"
        if profile_dir:
            manifest = Path(profile_dir).expanduser() / "NativeMessagingHosts" / (HOST_NAME + ".json")
        else:
            browser_dir = {
                "chrome": "Google/Chrome",
                # Ego Lite 0.6.4.28 uses Chromium's shared Google/Chrome host directory.
                "ego": "Google/Chrome",
                "dia": "Google/Chrome",
                "edge": "Microsoft Edge",
                "brave": "BraveSoftware/Brave-Browser",
                "chromium": "Chromium",
            }[browser]
            manifest = base / browser_dir / "NativeMessagingHosts" / (HOST_NAME + ".json")
        registry = None
        cli_bin = home / ".local/bin/hongyan"
    elif system == "win32":
        if browser in ("dia", "ego"):
            raise ValueError(f"{browser} 尚无已验证的 Windows 注册路径，请使用 --browser chrome/edge 或通过 --profile-dir 指定")
        local_app = user_dir("LOCALAPPDATA", "AppData/Local")
        runtime = local_app / "Hongyan/agent-bridge"
        manifest = (Path(profile_dir).expanduser() / "NativeMessagingHosts" / (HOST_NAME + ".json")) if profile_dir else (runtime / (HOST_NAME + ".json"))
        registry = {
            "chrome": "Software\\Google\\Chrome\\NativeMessagingHosts\\",
            "edge": "Software\\Microsoft\\Edge\\NativeMessagingHosts\\",
            "brave": "Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\",
            "chromium": "Software\\Chromium\\NativeMessagingHosts\\",
        }[browser] + HOST_NAME
        cli_bin = local_app / "Hongyan/bin/hongyan.cmd"
    elif system.startswith("linux"):
        if browser in ("dia", "ego"):
            raise ValueError(f"{browser} 尚无已验证的 Linux 注册路径，请使用 --browser chrome/edge/chromium 或通过 --profile-dir 指定")
        runtime = user_dir("XDG_DATA_HOME", ".local/share") / "Hongyan/agent-bridge"
        if profile_dir:
            manifest = Path(profile_dir).expanduser() / "NativeMessagingHosts" / (HOST_NAME + ".json")
        else:
            browser_dir = {
                "chrome": "google-chrome",
                "edge": "microsoft-edge",
                "brave": "BraveSoftware/Brave-Browser",
                "chromium": "chromium",
            }[browser]
            manifest = user_dir("XDG_CONFIG_HOME", ".config") / browser_dir / "NativeMessagingHosts" / (HOST_NAME + ".json")
        registry = None
        cli_bin = home / ".local/bin/hongyan"
    else:
        raise ValueError("当前系统尚不支持")
    launcher = runtime / ("host-launcher.bat" if system == "win32" else "host-launcher")
    return {
        "browser": browser,
        "runtime": runtime,
        "manifest": manifest,
        "launcher": launcher,
        "registry": registry,
        "cli_bin": cli_bin,
        "origins": ["chrome-extension://" + extension_id(item) + "/" for item in ids],
    }


def client_targets(selected_clients, home=None, with_mcp=True, system=None, env=None):
    home = Path(home or Path.home())
    requested = [c.strip().lower() for c in selected_clients.split(",") if c.strip()]
    chosen = [c for c in requested if c != "auto"]
    invalid = [c for c in chosen if c not in CLIENTS]
    if invalid:
        raise ValueError("不支持的客户端：" + ", ".join(invalid))
    if "auto" in requested:
        chosen.extend(detected_clients(home, system=system, env=env))
    if not chosen:
        raise ValueError("未检测到 AI 客户端。请用 --clients 指定当前客户端，例如 --clients workbuddy。")
    # Older installers also registered CodeBuddy alongside WorkBuddy. Keep that
    # compatibility, but never let a separate CodeBuddy error block WorkBuddy.
    if "workbuddy" in chosen and (home / ".codebuddy").is_dir():
        chosen.append("codebuddy")
    # Adding the IDE's higher priority mcp.json could hide all tools, approvals
    # and project preferences in the CLI's existing ~/.codebuddy.json.
    if ("codebuddy" in chosen and "codebuddy" not in requested and
            client_mcp_targets(home, "codebuddy-cli", system=system, env=env)[0] == home / ".codebuddy.json"):
        chosen = [c for c in chosen if c != "codebuddy"]
    chosen = list(dict.fromkeys(chosen))
    skills = {client: [p for _, p in skill_targets(home, [client], env=env)] for client in chosen}
    mcp = {client: client_mcp_targets(home, client, system=system, env=env) if with_mcp else []
           for client in chosen}
    return {"clients": chosen, "skills": skills, "mcp": mcp, "home": home}


def launcher_content(python_path, script_target, windows=False):
    if windows:
        if any(char in python_path + str(script_target) for char in '%\r\n"'):
            raise ValueError("Windows 启动器路径含不支持的字符")
        return '@echo off\r\nchcp 65001 >nul\r\n"' + python_path + '" "' + str(script_target) + '" %*\r\n'
    return "#!/bin/sh\nexec " + shlex.quote(python_path) + " " + shlex.quote(str(script_target)) + ' "$@"\n'


TRAE_DESKTOP = {"trae", "trae-cn"}
CLIENT_ENV_TARGETS = {"workbuddy", "claude", "claude-desktop", "antigravity", "cursor", "windsurf", *TRAE_DESKTOP}


def trae_python_command(python_path):
    # TRAE allows spaces inside an args item, but not in the executable name.
    if not re.search(r"\s", python_path):
        return python_path
    candidate = str(Path(python_path).resolve())
    if os.name == "nt" and re.search(r"\s", candidate):
        import ctypes
        short = ctypes.create_unicode_buffer(32768)
        size = ctypes.windll.kernel32.GetShortPathNameW(candidate, short, len(short))
        if 0 < size < len(short):
            candidate = short.value
    if (not re.search(r"\s", candidate) and Path(candidate).samefile(python_path)
            and re.fullmatch(r"python(?:[0-9.]+)?(?:\.exe)?", Path(candidate).name, re.I)):
        return candidate
    raise ValueError("TRAE 启动命令不能包含空格。请通过 --python 指定路径不含空格的 Python 3 可执行文件。")


def managed_entry_state(old, python_path, args, client=None):
    """Only repair entries we own. Matching entries with custom fields stay byte-for-byte intact."""
    if not isinstance(old, dict) or old.get("args") != args or old.get("type", "stdio") != "stdio":
        return False
    if old.get("disabled") is True or old.get("enabled") is False:
        raise ValueError("同名 hongyan 连接器已禁用，已保留原设置。请在客户端确认是否启用。")
    if mcp_client_conflict(client, old):
        raise ValueError("红研连接器的 HONGYAN_MCP_CLIENT 与当前客户端冲突，已保留原配置。请核对客户端标记。")
    if "url" in old or "serverUrl" in old:
        return False
    expected_env = {"HONGYAN_MCP_CLIENT": client} if client in CLIENT_ENV_TARGETS else None
    managed = not (set(old) - {"command", "args", "type", "env"}) and (
        "env" not in old or (expected_env and old["env"] == expected_env))
    if old.get("command") == python_path:
        if managed and expected_env and "env" not in old:
            return "upgrade"
        return True
    command = str(old.get("command") or "")
    # The runtime's cli.py identifies the entry; only the interpreter moved (for example a Python upgrade).
    return "upgrade" if managed and re.fullmatch(r"python(?:[0-9.]+)?(?:\.exe)?", Path(command).name, re.I) else False


def _mcp_toml_matches(existing_text, python_path, args, client):
    servers = mcp_toml_servers(existing_text)
    if not isinstance(servers, dict):
        raise ValueError("TOML 中的 mcp_servers 格式无效，已保留。")
    if "hongyan" not in servers:
        return None
    return managed_entry_state(servers["hongyan"], python_path, args, client)


def read_config(path):
    if path.is_symlink():
        raise ValueError(f"MCP 配置路径不能是符号链接：{path}")
    if not path.exists():
        return None
    if not path.is_file() or not 0 < path.stat().st_size <= 16 * 1024 * 1024:
        raise ValueError(f"MCP 配置为空、过大或并非常规文件，已保留：{path}")
    return path.read_bytes()


def verified_mcp(client, path, cli_script):
    # An AI may run the installer with its bundled Python while the active
    # connection uses another interpreter. Do not invalidate a working session.
    # Inspect the entry and its receipt only, never run its command.
    runtime = cli_script.parent
    state, fingerprint = _inspect_mcp(client, path, runtime)
    return state == "configured" and bool(_recent_mcp_success(client, runtime, fingerprint))


def plan_mcp_toml(path, python_path, cli_script, client="codex", *, keep_verified=False):
    previous = read_config(path)
    existing_text = previous.decode("utf-8") if previous is not None else ""
    args = [str(cli_script), "mcp"]
    matched = None
    if existing_text:
        matched = _mcp_toml_matches(existing_text, python_path, args, client)
        if matched is True:
            return None
        if matched is False:
            raise ValueError(f"已有其他同名 hongyan 连接器，已停止安装并保留原配置：{path}")
    section = (
        "[mcp_servers.hongyan]\n"
        f"command = {json.dumps(python_path, ensure_ascii=False)}\n"
        f"args = {json.dumps(args, ensure_ascii=False)}\n"
    )
    if matched == "upgrade":
        if keep_verified and verified_mcp(client, path, cli_script):
            return None
        blocks = list(MCP_TOML_SECTION.finditer(existing_text))
        command = re.compile(r"""(?m)^([ \t]*command[ \t]*=[ \t]*)(?:"(?:\\.|[^"\\\n])*"|'[^'\n]*')(?=[ \t]*(?:#[^\n]*)?\r?$)""")
        if len(blocks) != 1 or len(command.findall(blocks[0].group(1))) != 1:
            raise ValueError(f"已有 hongyan 连接器格式无法安全更新，已停止安装并保留原配置：{path}")
        start, end = blocks[0].span(1)
        updated = command.sub(lambda m: m[1] + json.dumps(python_path, ensure_ascii=False), existing_text[start:end])
        new_text = existing_text[:start] + updated + existing_text[end:]
    elif existing_text and not existing_text.endswith("\n"):
        new_text = existing_text + "\n\n" + section
    elif existing_text:
        new_text = existing_text + ("" if existing_text.endswith("\n\n") else "\n") + section
    else:
        new_text = section
    if _mcp_toml_matches(new_text, python_path, args, client) is not True:
        raise ValueError("未能确认 TOML 用户级配置，已保留原文件。")
    return previous, new_text.encode("utf-8")


def read_json_mcp(path, section):
    previous = read_config(path)
    try:
        existing = json.loads(previous.decode("utf-8-sig"), object_pairs_hook=unique_keys) if previous is not None else {}
    except (json.JSONDecodeError, RecursionError):
        raise ValueError("配置含注释或 JSON 格式不完整，已保留原文件。请用 --bridge-only 获取启动参数，从客户端添加。") from None
    if not isinstance(existing, dict) or not isinstance(existing.get(section, {}), dict):
        raise ValueError(f"MCP 配置格式无效：{path}")
    return previous, existing


def plan_dsh(path, python_path, cli_script, *, keep_verified=False):
    """Append a single server to the desktop profile, not the shared servers map."""
    if path.parent.is_symlink() or path.parent.parent.is_symlink():
        raise ValueError("DeepSeek Harness 的配置目录是链接，请在应用内添加红研。")
    previous = read_config(path)
    raw = previous.decode("utf-8-sig") if previous else "[]\n"
    state, old = dsh_mcp_entry(path, raw)
    args = [str(cli_script), "mcp"]
    if state == "disabled":
        raise ValueError("DeepSeek Harness 已停用 hongyan，请在连接器中核对。")
    if state != "not_registered":
        if not state and (managed_entry_state(old, python_path, args, "dsh") is True or
                          (keep_verified and verified_mcp("dsh", path, cli_script))):
            return None
        raise ValueError("DeepSeek Harness 已有同名或自定义连接器。已保留，请在「插件 → 连接器」核对 hongyan。")
    # Accept the stock [] or an existing block list only. Never round-trip the
    # user's YAML or evaluate Cordis !tags. JSON is a YAML flow mapping.
    body = re.sub(r"(?m)^(?:[ \t]*#[^\n]*)?\r?\n", "", raw).strip()
    if re.fullmatch(r"\[\][ \t]*(?:#[^\n]*)?", body):
        raw = re.sub(r"(?m)^[ \t]*\[\]", "", raw, count=1)
    elif not body.startswith("- ") or re.search(r"(?m)^(?!- |#|\s|$)", raw):
        raise ValueError("无法安全追加到 DeepSeek Harness 现有配置，已保留。请在插件的连接器里添加本地 MCP。")
    config = {"serverName": "hongyan", "transport": "stdio", "command": python_path,
              "args": args, "env": {"HONGYAN_MCP_CLIENT": "dsh"}}
    newline = "\r\n" if "\r\n" in raw else "\n"
    row = ["- insert:", f"    - id: {DSH_ROW}", f"      name: '{DSH_SERVER}'",
           "      config: " + json.dumps(config, ensure_ascii=False), ""]
    updated = raw + ("" if raw.endswith("\n") else newline) + newline.join(row)
    if dsh_mcp_entry(path, updated) != ("", config):
        raise ValueError("无法确认 DeepSeek Harness 的连接配置，请在应用内核对。")
    charset = "utf-8-sig" if previous and previous.startswith(b"\xef\xbb\xbf") else "utf-8"
    return previous, updated.encode(charset)


def plan_mcp(path, python_path, cli_script, client=None, *, workbuddy_peer=None, keep_verified=False):
    fmt = mcp_format(client) if client else ("toml" if path.suffix == ".toml" else "json")
    if fmt == "cordis":
        return plan_dsh(path, python_path, cli_script, keep_verified=keep_verified)
    if fmt == "toml":
        return plan_mcp_toml(path, python_path, cli_script, client or "codex", keep_verified=keep_verified)
    section = "mcp" if fmt == "opencode" else "mcpServers"
    previous, existing = read_json_mcp(path, section)
    servers = existing.setdefault(section, {})
    # Only fill a missing entry, validate it below, and never merge two sets of personal settings.
    inherited = False
    peer_path = workbuddy_peer if client == "workbuddy" else None
    if client in TRAE_DESKTOP:
        python_path = trae_python_command(python_path)
        # An existing primary file may still be missing this particular server.
        # Preserve disabled or customized legacy entries without writing to the retired location.
        peer_path = path.parent / "settings/mcp.json"
    if peer_path and "hongyan" not in servers:
        _, peer = read_json_mcp(peer_path, section)
        if "hongyan" in peer.get(section, {}):
            servers["hongyan"] = peer[section]["hongyan"]
            inherited = True
    args = [str(cli_script), "mcp"]
    entry = {"command": python_path, "args": args}
    if fmt == "opencode":
        entry = {"type": "local", "command": [python_path, *args]}
    elif fmt == "copilot":
        entry.update(type="stdio", tools=["*"])
    elif client in CLIENT_ENV_TARGETS:
        entry["env"] = {"HONGYAN_MCP_CLIENT": client}
    if "hongyan" in servers:
        old = servers["hongyan"]
        if fmt == "opencode" and isinstance(old, dict):
            command = old.get("command")
            if old.get("type") == "local" and isinstance(command, list) and command and "args" not in old:
                old = {**old, "command": command[0], "args": command[1:], "type": "stdio"}
            else:
                old = None
        elif fmt == "copilot" and isinstance(old, dict):
            if old.get("tools") != ["*"]:
                raise ValueError("同名 hongyan 连接器有自定义工具权限，已保留。")
            old = {key: value for key, value in old.items() if key != "tools"}
        state = managed_entry_state(old, python_path, args, client)
        if state is False:
            raise ValueError(f"已有其他同名 hongyan 连接器，已停止安装并保留原配置：{path}")
        if state is True or (keep_verified and verified_mcp(client, peer_path if inherited else path, cli_script)):
            if not inherited:
                return None
            entry = servers["hongyan"]
        else:
            entry = {**servers["hongyan"], **entry}
    servers["hongyan"] = entry
    return previous, (json.dumps(existing, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def write_config(path, previous, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(content)
    try:
        if path.is_symlink() or (path.read_bytes() if path.exists() else None) != previous:
            raise ValueError(f"安装期间配置已变化，请重新运行：{path}")
        os.replace(temp.name, path)
    finally:
        if os.path.exists(temp.name):
            os.unlink(temp.name)


def client_issue(exc):
    # Never forward parse errors, file contents, or environment variables from other clients.
    if isinstance(exc, OSError):
        return "无法读写客户端配置，请检查目录权限并重新运行。"
    if type(exc) is ValueError:
        return str(exc)
    return "配置文件格式无效，已保留原文件。请在客户端检查后重试。"


def prepare_clients(targets, python_path, cli_script, known_skills, skill_only, *, keep_verified=False):
    plans = []
    for client in targets["clients"]:
        paths = targets["mcp"][client]
        row = {"client": client, "scope": "user", "state": "planned"}
        configs, skills, preserved = {}, {}, []
        plans.append((row, configs, skills, preserved))
        try:
            if not paths and not (skill_only and targets["skills"][client]):
                raise ValueError("该客户端没有可用的安装目标，请检查客户端和安装选项。")
            if paths:
                row["path"] = str(paths[0])
                if (client == "codebuddy" and
                        client_mcp_targets(targets["home"], "codebuddy-cli")[0] == targets["home"] / ".codebuddy.json"):
                    raise ValueError("创建 IDE 配置会遮蔽已有 CodeBuddy CLI 配置，请先使用 --clients codebuddy-cli。")
            for index, path in enumerate(paths):
                try:
                    peer = paths[1 - index] if client == "workbuddy" and len(paths) == 2 else None
                    configs[path] = plan_mcp(path, python_path, cli_script, client, workbuddy_peer=peer,
                                             keep_verified=keep_verified)
                except (ValueError, OSError) as exc:
                    # Never bypass an existing custom legacy entry by creating a
                    # second copy. A working primary can still keep its own settings.
                    if path == paths[0]:
                        raise
                    primary_update = configs[paths[0]]
                    if primary_update and (not primary_update[0] or "hongyan" not in json.loads(
                            primary_update[0].decode("utf-8-sig")).get("mcpServers", {})):
                        raise
                    row.setdefault("warnings", []).append(f"{path}：{client_issue(exc)}")
            for path in targets["skills"][client]:
                if path.is_symlink():
                    raise ValueError(f"Skill 目标不能是符号链接：{path}")
                previous = path.read_bytes() if path.exists() else None
                if previous is not None and previous not in known_skills:
                    preserved.append(path)
                else:
                    skills[path] = previous
        except (ValueError, OSError) as exc:
            row.update(state="blocked", issue=client_issue(exc))
    return plans


def install_clients(plans, python_path, cli_script, bundled_skill, *, keep_verified=False):
    written = set()
    for row, configs, skills, _ in plans:
        if row["state"] == "blocked":
            continue
        try:
            for path, update in configs.items():
                try:
                    if update is not None and path not in written:
                        write_config(path, *update)
                    # Read back even for unchanged and shared files. A plan alone
                    # doesn't prove the entry is still present after installation.
                    if plan_mcp(path, python_path, cli_script, row["client"], keep_verified=keep_verified) is not None:
                        raise ValueError(f"未能确认用户级 MCP 配置，请重试：{path}")
                    written.add(path)
                except (ValueError, OSError) as exc:
                    if str(path) == row["path"]:
                        raise
                    row.setdefault("warnings", []).append(f"{path}：{client_issue(exc)}")
            for path, previous in skills.items():
                if previous != bundled_skill and path not in written:
                    write_config(path, previous, bundled_skill)
                    written.add(path)
            row["state"] = "configured" if configs else "skill_only"
        except (ValueError, OSError) as exc:
            row.update(state="blocked", issue=client_issue(exc))


def report_clients(summary, plans):
    results = [row for row, *_ in plans]
    active = [(configs, skills, kept) for row, configs, skills, kept in plans if row["state"] != "blocked"]
    warnings = [f"{row['client']}：{issue}" for row in results
                for issue in ([row["issue"]] if "issue" in row else []) + row.get("warnings", [])]
    summary["clientResults"] = results
    summary["warnings"] = warnings
    if not plans:
        summary["status"] = "planned" if summary["dryRun"] else "bridge_only"
        summary["nextStep"] = "仅安装本机助手。支持本地 MCP 的客户端可导入 mcpConfig，命令行请使用 cliBin。"
    else:
        summary["status"] = "blocked" if not active else ("partial" if warnings else results[0]["state"])
    summary["mcpConfigs"] = list(dict.fromkeys(str(p) for configs, _, _ in active for p in configs))
    summary["skills"] = list(dict.fromkeys(str(p) for _, skills, _ in active for p in skills))
    summary["preservedSkills"] = list(dict.fromkeys(str(p) for _, _, kept in active for p in kept))
    if summary["status"] == "configured":
        summary["nextStep"] = "已回读用户级配置。重新加载客户端，在新对话通过 MCP 调用 hongyan_status 验证。"
    elif warnings:
        summary["nextStep"] = "请按 clientResults 分别处理未完成的客户端，保留个人设置。"
    for warning in warnings:
        print(warning, file=sys.stderr)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 1 if summary["status"] == "blocked" else (2 if warnings else 0)


def previous_package(runtime, source):
    """Archive only managed helper files, never runtime IPC or client settings."""
    files = {}
    changed = False
    for name in PACKAGE_FILES:
        src, dst = source / name, runtime / name
        if dst.is_symlink() or not src.is_file():
            raise ValueError(f"请检查安装文件：{name}")
        if dst.is_file():
            files[name] = dst.read_bytes()
            changed |= files[name] != src.read_bytes()
    if not changed:
        return None, {}
    digest = hashlib.sha256()
    for name, data in files.items():
        digest.update(name.encode() + hashlib.sha256(data).digest())
    return runtime / "previous" / digest.hexdigest(), files


def main(argv=None):
    # Agents pipe the installer output, including paths and messages, on Windows.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure") and not stream.isatty():
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="安装红研 AI Agent 连接助手（支持 Ego Lite、Chrome、Edge、Brave、Dia 与 Codex/Claude Code/WorkBuddy）")
    parser.add_argument("--extension-id", action="append", required=True, type=extension_id)
    parser.add_argument("--browser", action="append", choices=BROWSERS, help="可重复指定多个浏览器，例如 --browser ego --browser chrome（默认 chrome）")
    parser.add_argument("--profile-dir", help="可选：手动指定浏览器查找 NativeMessagingHosts 的上级目录")
    parser.add_argument("--python", dest="python_path", help="Python 3 可执行文件路径")
    parser.add_argument("--clients", help="优先指定当前客户端，可追加 ,auto。支持：" + ", ".join(CLIENTS))
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--with-mcp", action="store_true", help="兼容旧指引，默认已注册用户级 MCP")
    mode.add_argument("--skill-only", action="store_true", help="仅写入技能和助手，保留现有 MCP 配置")
    mode.add_argument("--bridge-only", action="store_true", help="只安装本机助手，提供导入参数，不修改 AI 客户端")
    parser.add_argument("--repair", action="store_true", help="按当前安装包重新检查并修复受管配置，保留个人修改")
    parser.add_argument("--home", help="覆盖用户主目录（隔离测试用）")
    parser.add_argument("--dry-run", action="store_true", help="仅打印安装计划，不写入文件")
    parser.add_argument("--selftest", action="store_true", help="安装后执行本地自检")
    args = parser.parse_args(argv)
    if args.bridge_only and args.clients is not None:
        parser.error("--bridge-only 不能与 --clients 一起使用")

    try:
        home = Path(args.home).expanduser().absolute() if args.home else Path.home()
        target_env = {} if args.home else None
        keep_verified = args.python_path is None
        python_path = str(Path(sys.executable if keep_verified else args.python_path).expanduser().absolute())
        if any(char in python_path for char in "\r\n") or not Path(python_path).is_file() or not os.access(python_path, os.X_OK):
            raise ValueError("指定的 Python 路径无效")

        browsers = list(dict.fromkeys(args.browser or ["chrome"]))
        if args.profile_dir and len(browsers) > 1:
            raise ValueError("使用 --profile-dir 时请只指定一个浏览器")

        by_registration = {}
        for browser in browsers:
            plan = install_plan(args.extension_id, browser, home=home, profile_dir=args.profile_dir, env=target_env)
            by_registration.setdefault((plan["manifest"], plan["registry"]), plan)
        plans = list(by_registration.values())
        primary = plans[0]
        targets = {"clients": []} if args.bridge_only else client_targets(
            args.clients or "auto", home=home, with_mcp=not args.skill_only, env=target_env)

        for check in (primary["runtime"], primary["launcher"], primary["cli_bin"]):
            if check.is_symlink():
                raise ValueError(f"安装目标不能是符号链接：{check}")

        bundled_skill = Path(__file__).resolve().with_name("SKILL.md").read_bytes()
        installed_skill = primary["runtime"] / "SKILL.md"
        previous_skill = installed_skill.read_bytes() if installed_skill.is_file() and not installed_skill.is_symlink() else None
        # Clients may be upgraded on separate days. A previously shipped skill is
        # still managed even when another client has already updated the runtime.
        known_skills = {bundled_skill, previous_skill}
        archive = primary["runtime"] / "previous"
        if archive.is_symlink():
            raise ValueError(f"备份目录不能是符号链接：{archive}")
        for old in archive.glob("*/SKILL.md"):
            if re.fullmatch("[a-f0-9]{64}", old.parent.name) and not old.parent.is_symlink() and not old.is_symlink():
                known_skills.add(old.read_bytes())
        for plan in plans:
            if plan["manifest"].is_symlink():
                raise ValueError(f"安装目标不能是符号链接：{plan['manifest']}")
            if plan["manifest"].is_file():
                existing = json.loads(plan["manifest"].read_text(encoding="utf-8"))
                if existing.get("name") != HOST_NAME or existing.get("path") != str(plan["launcher"]):
                    raise ValueError(f"已有同名 Native Messaging 配置来自其他位置，请先核对：{plan['manifest']}")
                for origin in existing.get("allowed_origins", []):
                    if re.fullmatch(r"chrome-extension://[a-p]{32}/", str(origin)) and origin not in plan["origins"]:
                        plan["origins"].append(origin)

        source_dir = Path(__file__).resolve().parent
        runtime = primary["runtime"]
        client_plans = prepare_clients(targets, python_path, runtime / "cli.py", known_skills, args.skill_only,
                                       keep_verified=keep_verified)
        diagnostic_home = home if args.home else None
        backup, files = previous_package(runtime, source_dir)
        summary = {
            "previousPackage": str(backup) if backup else None,
            "packageComparison": helper_diagnostics(diagnostic_home, targets["clients"]),
            "host": HOST_NAME,
            "browsers": browsers,
            "runtime": str(primary["runtime"]),
            "manifests": [str(p["manifest"]) for p in plans],
            "cliBin": str(primary["cli_bin"]),
            "clients": targets["clients"],
            "mode": "repair" if args.repair else "install",
            "scope": "user",
            "dryRun": args.dry_run,
        }
        if args.bridge_only:
            summary["mcpConfig"] = {"mcpServers": {"hongyan": {
                "command": python_path, "args": [str(runtime / "cli.py"), "mcp"]}}}
        if args.dry_run or (client_plans and all(row["state"] == "blocked" for row, *_ in client_plans)):
            return report_clients(summary, client_plans)

        runtime.mkdir(parents=True, exist_ok=True, mode=0o700)
        if backup:
            if backup.parent.is_symlink() or backup.is_symlink():
                raise ValueError(f"备份目录不能是符号链接：{backup}")
            backup.mkdir(parents=True, exist_ok=True, mode=0o700)
            for name, data in files.items():
                dst = backup / name
                if dst.is_symlink() or (dst.exists() and dst.read_bytes() != data):
                    raise ValueError(f"已有备份内容不一致：{dst}")
                if not dst.exists():
                    with dst.open("xb") as handle:
                        handle.write(data)
        for name in PACKAGE_FILES:
            src = source_dir / name
            dst = primary["runtime"] / name
            if src != dst:
                shutil.copyfile(src, dst)
            dst.chmod(0o600 if name.endswith(".py") else 0o644)

        windows = os.name == "nt"
        host_target = primary["runtime"] / "host.py"
        cli_target = primary["runtime"] / "cli.py"

        with open(primary["launcher"], "w", encoding="utf-8", newline="") as handle:
            handle.write(launcher_content(python_path, host_target, windows=windows))
        primary["launcher"].chmod(0o700)

        primary["cli_bin"].parent.mkdir(parents=True, exist_ok=True)
        with open(primary["cli_bin"], "w", encoding="utf-8", newline="") as handle:
            handle.write(launcher_content(python_path, cli_target, windows=windows))
        primary["cli_bin"].chmod(0o755)

        for plan in plans:
            plan["manifest"].parent.mkdir(parents=True, exist_ok=True)
            plan["manifest"].write_text(
                json.dumps(
                    {
                        "name": HOST_NAME,
                        "description": "Hongyan AI Agent Bridge for Codex, Claude Code, and WorkBuddy",
                        "path": str(plan["launcher"]),
                        "type": "stdio",
                        "allowed_origins": plan["origins"],
                    },
                    ensure_ascii=False,
                    indent=2,
                )
                + "\n",
                encoding="utf-8",
            )
            if plan["registry"] and not args.home:
                import winreg
                with winreg.CreateKey(winreg.HKEY_CURRENT_USER, plan["registry"]) as key:
                    winreg.SetValueEx(key, "", 0, winreg.REG_SZ, str(plan["manifest"]))

        install_clients(client_plans, python_path, cli_target, bundled_skill, keep_verified=keep_verified)
        summary["helper"] = helper_diagnostics(diagnostic_home, targets["clients"])
        summary["helper"]["skillPath"] = str(installed_skill)
        cli_parent = str(primary["cli_bin"].parent)
        path_entries = {str(Path(p).expanduser()) for p in os.environ.get("PATH", "").split(os.pathsep) if p}
        summary["pathInEnv"] = cli_parent in path_entries
        if not summary["pathInEnv"]:
            summary["pathHint"] = f"若终端提示找不到 hongyan，可将 {cli_parent} 加入 PATH，或直接运行 {primary['cli_bin']}"
        if args.selftest:
            env = dict(os.environ, HOME=str(home), USERPROFILE=str(home), PYTHONIOENCODING="utf-8")
            if args.home:
                for name in ("CODEX_HOME", "CLAUDE_CONFIG_DIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "APPDATA",
                             "LOCALAPPDATA", "HONGYAN_AGENT_DIR", "CLINE_MCP_SETTINGS_PATH", "COPILOT_HOME", "DSH_HOME"):
                    env.pop(name, None)
            command = [python_path, str(host_target), "--doctor", "--runtime-dir", str(runtime)]
            if args.bridge_only:
                command.append("--bridge-only")
            check = subprocess.run(command, env=env, stdout=subprocess.PIPE, check=True)
            summary["selftest"] = json.loads(check.stdout)
        return report_clients(summary, client_plans)
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
