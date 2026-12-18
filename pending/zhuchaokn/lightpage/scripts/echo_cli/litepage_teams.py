"""Manage LightPage teams through bounded, authenticated commands."""

import argparse
import json
import re
import sys
import uuid

from echo_cli.compat import subparsers
from echo_cli.user_ids import user_reference

ROOT = "/v1/hosting/teams"


def team_reference(value):
    if re.fullmatch(r"[a-z0-9]{8}", value):
        return value
    try:
        return str(uuid.UUID(value))
    except ValueError:
        raise argparse.ArgumentTypeError("Use the 8-character team code or legacy UUID") from None


def display_team(team):
    code = team.pop("code", None)
    if code:
        team["id"] = code
    return team


def commands(root):
    group = root.add_parser("team", help="创建团队、邀请成员和处理加入申请")
    group.set_defaults(command="team")
    actions = subparsers(group, dest="team_command", metavar="子命令")
    create = actions.add_parser("create", help="创建团队并成为创建者")
    create.add_argument("name")
    create.add_argument("--operation-id", type=uuid.UUID, help="结果不确定时用同一 ID 重试")
    for name, help_text in (
        ("list", "查看我的团队、邀请和申请"),
        ("members", "查看团队成员"),
        ("requests", "查看待处理的加入申请"),
    ):
        listing = actions.add_parser(name, help=help_text)
        if name != "list":
            listing.add_argument("team_id", metavar="TEAM_CODE", type=team_reference)
        listing.add_argument("--cursor", type=uuid.UUID if name == "list" else user_reference)
        listing.add_argument("--limit", type=int, choices=range(1, 21), default=10, metavar="1-20")
    for name, help_text in (
        ("join", "向指定团队申请加入"),
        ("accept", "接受管理员的邀请"),
        ("decline", "谢绝管理员的邀请"),
        ("leave", "退出团队并放弃团队访问资格"),
        ("invite", "邀请指定账号"),
        ("approve", "批准指定账号的加入申请"),
        ("reject", "拒绝指定账号的加入申请"),
        ("remove", "移除成员并撤销其团队访问资格"),
        ("set-role", "设为管理员或恢复为普通成员"),
    ):
        action = actions.add_parser(name, help=help_text)
        action.add_argument("team_id", metavar="TEAM_CODE", type=team_reference)
        if name not in {"join", "accept", "decline", "leave"}:
            action.add_argument("uid", type=user_reference)
        if name == "set-role":
            action.add_argument("role", choices=("admin", "member"))


def execute(api, args):
    action = args.team_command
    if action == "create":
        operation = args.operation_id or uuid.uuid4()
        # Write before sending so a lost response can be retried with the same identifier.
        print(json.dumps({"event": "team_create", "operation_id": str(operation)}), file=sys.stderr)
        team = api.request(
            "POST",
            ROOT,
            authenticated=True,
            json={"name": args.name},
            headers={"Idempotency-Key": str(operation)},
        )
        return display_team(team)
    base = ROOT if action == "list" else "{}/{}".format(ROOT, args.team_id)
    if action in {"list", "members", "requests"}:
        path = base if action == "list" else base + "/" + action
        params = {"limit": args.limit}
        if args.cursor:
            params["cursor"] = str(args.cursor)
        result = api.request("GET", path, authenticated=True, params=params)
        if action == "list":
            result["items"] = [display_team(team) for team in result["items"]]
        return result
    if action in {"join", "accept", "decline", "leave"}:
        return api.request("PUT", base + "/membership/" + action, authenticated=True)
    if action in {"invite", "approve", "reject"}:
        path = "{}/requests/{}/{}".format(base, args.uid, action)
        return api.request("PUT", path, authenticated=True)
    path = "{}/members/{}".format(base, args.uid)
    if action == "remove":
        return api.request("DELETE", path, authenticated=True)
    return api.request("PUT", path, authenticated=True, json={"role": args.role})
