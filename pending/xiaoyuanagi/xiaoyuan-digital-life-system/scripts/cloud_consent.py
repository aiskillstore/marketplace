#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小袁数字生命系统 v1.1.2 云服务风险告知与显式同意工具。

默认 runtime/config/runtime.json 的 modes.allow_cloud=false，云服务关闭。
即使手动改为 true，真实外脑请求仍需本工具交互式写入 cloud_consent.json 才放行；
本工具不联网、不读取或保存任何 API key。

用法：
  python scripts/cloud_consent.py status
  python scripts/cloud_consent.py grant
  python scripts/cloud_consent.py revoke
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNTIME_CONFIG = ROOT / "runtime" / "config" / "runtime.json"
CONSENT_PATH = ROOT / "runtime" / "config" / "cloud_consent.json"
POLICY_VERSION = "v1.1.2"
CONSENT_PHRASE = "我已知悉并同意数据外传"

RISK_NOTICE = """【云服务与数据外传风险告知】
1. 仅当 runtime/config/runtime.json 的 modes.allow_cloud 明确为 true 时，才讨论启用外脑云服务；默认值是 false，本工具不会自动改写它。
2. 启用并配置第三方 API key 后，系统可能把你的提示词、任务上下文等发送到非本地第三方模型服务（例如 OpenAI 兼容接口、DeepSeek 等），数据将受该第三方隐私政策约束。
3. 系统在发送前会本地检测并拦截疑似私钥、API key/token、密码、身份证件号、银行卡号、手机号、邮箱等输入；但规则检测不保证 100% 识别，请勿主动输入敏感个人信息或机密材料。
4. 只有你本人阅读本告知并输入确认短语后，grant 才会写入本机 cloud_consent.json；可随时 revoke 撤回。撤回或删除同意文件后，下一次真实外脑请求会被本地拦截。
5. 本包不包含模型权重、API key、私有聊天状态或用户文件。"""


def _load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _allow_cloud() -> bool:
    cfg = _load_json(RUNTIME_CONFIG)
    if not isinstance(cfg, dict):
        return False
    modes = cfg.get("modes")
    return isinstance(modes, dict) and modes.get("allow_cloud") is True


def _consent_valid() -> bool:
    obj = _load_json(CONSENT_PATH)
    return bool(
        isinstance(obj, dict)
        and obj.get("granted") is True
        and obj.get("policy_version") == POLICY_VERSION
    )


def cmd_status(as_json: bool) -> int:
    allow = _allow_cloud()
    consent = _consent_valid()
    out = {
        "runtime_config": str(RUNTIME_CONFIG),
        "consent_file": str(CONSENT_PATH),
        "allow_cloud": allow,
        "consent_granted": consent,
        "effective_cloud_access": bool(allow and consent),
        "policy_version": POLICY_VERSION,
    }
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 0


def cmd_grant() -> int:
    if not _allow_cloud():
        print("当前 modes.allow_cloud 不是 true，云服务保持关闭；未写入同意文件。")
        print("如确需启用，请先由本人阅读 SKILL.md 隐私说明，手动把 runtime/config/runtime.json 的 modes.allow_cloud 改为 true，再重新运行 grant。")
        return 2
    print(RISK_NOTICE)
    print("\n如你已阅读并理解上述风险，请原样输入下面这行确认短语；输入其他内容将取消：")
    print(CONSENT_PHRASE)
    try:
        answer = input("> ").strip()
    except EOFError:
        print("\n未检测到交互输入，已取消，未写入同意文件。")
        return 3
    if answer != CONSENT_PHRASE:
        print("确认短语不匹配，已取消，未写入同意文件。")
        return 4
    payload = {
        "granted": True,
        "policy_version": POLICY_VERSION,
        "consent_phrase": CONSENT_PHRASE,
        "acknowledged_at": datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds"),
        "runtime_allow_cloud": True,
        "note": "用户已阅读 v1.1.2 云服务与数据外传风险告知并明确确认；可运行 revoke 撤回。",
    }
    CONSENT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("已写入本机同意文件；下一次真实外脑请求仍需通过敏感输入检测。可随时运行 revoke 撤回。")
    return 0


def cmd_revoke() -> int:
    payload = {
        "granted": False,
        "policy_version": POLICY_VERSION,
        "revoked_at": datetime.now(timezone(timedelta(hours=8))).isoformat(timespec="seconds"),
        "note": "用户已撤回云服务数据外传同意；真实外脑请求将被本地拦截。",
    }
    CONSENT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("已撤回云服务数据外传同意，真实外脑请求将被本地拦截。")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="小袁数字生命系统 v1.1.2 云服务风险告知与显式同意工具")
    parser.add_argument("action", choices=["status", "grant", "revoke"], nargs="?", default="status")
    parser.add_argument("--json", action="store_true", help="status 输出 JSON（默认即 JSON）")
    args = parser.parse_args()
    if args.action == "status":
        return cmd_status(True)
    if args.action == "grant":
        return cmd_grant()
    return cmd_revoke()


if __name__ == "__main__":
    raise SystemExit(main())
