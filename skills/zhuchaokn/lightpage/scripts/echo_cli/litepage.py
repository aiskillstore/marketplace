"""LitePage's small, standalone publishing command surface."""

import argparse
import base64
import hashlib
import json
import os
import re
import socket
import sys
import uuid
from pathlib import Path
from urllib.parse import urlparse

from echo_cli import (
    litepage_access,
    litepage_comments,
    litepage_db,
    litepage_mail,
    litepage_referrals,
    litepage_teams,
    litepage_update,
    transport,
)
from echo_cli.client import API, APIError, checked
from echo_cli.compat import subparsers
from echo_cli.credentials import CredentialStore, atomic_json
from echo_cli.litepage_bundle import bundle
from echo_cli.litepage_feedback import submit as submit_feedback
from echo_cli.litepage_tags import exact as exact_tag
from echo_cli.litepage_tags import parse as parse_tags
from echo_cli.notices import output as notice_output
from echo_cli.qr import create_login_qr
from echo_cli.skill_version import LITEPAGE_SKILL_VERSION

DEFAULT_SERVER = "https://lightpage.hqdx.store"
VISIBILITY_MODES = ("public", "link", "password", "approval", "onlyme")


def credential_store(server, directory):
    store = CredentialStore(server, directory=directory)
    # The official product moved its API origin, but both hosts use the same
    # hosting devices. Keep the old file (and lock) instead of copying secrets.
    if server == DEFAULT_SERVER and not store.path.exists() and not store.pending_path.exists():
        legacy = CredentialStore("https://echo.hqdx.store", directory=directory)
        if legacy.path.exists():
            return legacy
    return store


class LitePageAPI(API):
    skill_name = "lightpage"
    skill_version = LITEPAGE_SKILL_VERSION

    def prepare_login_body(self, body):
        receipt = litepage_referrals.pending(self)
        return {**body, **litepage_referrals.fields(receipt)}

    def request(self, method, path, **kwargs):
        if path == "/v1/hosting/read-web":
            return checked(self.send(method, path, response_limit=2 * 1024 * 1024, **kwargs))
        if path in {"/v1/hosting/feedback"}:
            # Anonymous feedback never reads credentials, refreshes or registers.
            kwargs.pop("authenticated", None)
            return checked(self.send(method, path, retry=True, **kwargs))
        return super().request(method, path, **kwargs)

    def send(self, method, path, **kwargs):
        if path in {"/v1/hosting/feedback", "/v1/hosting/read-web"}:
            kwargs["headers"] = {
                k: v for k, v in kwargs.get("headers", {}).items() if k.lower() != "authorization"
            }
        if path in {"/v1/auth/anonymous", "/v1/auth/connect", "/v1/auth/bind", "/v1/me"}:
            path = path.replace("/v1/", "/v1/hosting/", 1)
        response = super().send(method, path, **kwargs)
        receipt = kwargs.get("json", {}).get("lp_ref") or kwargs.get("json", {}).get(
            "referral_receipt"
        )
        if receipt and path == "/v1/hosting/auth/anonymous" and response.status_code < 300:
            litepage_referrals.acknowledge(
                self, receipt, response.json().get("referral_status", "submitted")
            )
        return response


def read_size(value):
    try:
        size = int(value)
    except ValueError:
        raise argparse.ArgumentTypeError("Use an integer from 1 to 262144") from None
    if not 1 <= size <= 262144:
        raise argparse.ArgumentTypeError("Use an integer from 1 to 262144")
    return size


def profile_uid(value):
    if not re.fullmatch(r"[a-z0-9]{10}", value):
        raise argparse.ArgumentTypeError("UID must be 10 lowercase letters or digits")
    return value


def profile_limit(value):
    try:
        limit = int(value)
    except ValueError:
        raise argparse.ArgumentTypeError("Use an integer from 1 to 20") from None
    if not 1 <= limit <= 20:
        raise argparse.ArgumentTypeError("Use an integer from 1 to 20")
    return limit


def profile_cursor(value):
    if not value or len(value) > 400:
        raise argparse.ArgumentTypeError("Cursor must contain 1–400 characters")
    return value


def server_option(root):
    root.add_argument("--server", default=os.getenv("LITEPAGE_SERVER", DEFAULT_SERVER))


def publish_arguments(cmd, *, update=False, canonical=False):
    if update:
        cmd.add_argument("site_id", type=uuid.UUID)
    cmd.add_argument("source", type=Path)
    if not update:
        cmd.add_argument(
            "--as",
            dest="page_kind",
            choices=("home", "manage"),
            help="发布为个人主页或个人管理后台",
        )
    cmd.add_argument("--title")
    if not canonical or not update:
        cmd.add_argument(
            "--password-file",
            type=Path,
            help="UTF-8 file containing a sharing password; never printed",
        )
    if canonical:
        if update:
            cmd.set_defaults(sharing=None, password_file=None)
        else:
            cmd.add_argument(
                "--visibility", dest="sharing", choices=VISIBILITY_MODES + ("private", "team")
            )
            cmd.add_argument(
                "--team",
                dest="team_id",
                type=litepage_teams.team_reference,
                default=argparse.SUPPRESS,
            )
        cmd.set_defaults(visibility=None)
    else:
        selection = cmd.add_mutually_exclusive_group()
        selection.add_argument("--visibility", choices=["public", "private"])
        selection.add_argument("--sharing", choices=VISIBILITY_MODES)
    home = cmd.add_mutually_exclusive_group()
    home.add_argument(
        "--without-home",
        dest="home_enabled",
        action="store_false",
        default=None,
        help="Hide the standard Home entry; preserve on subsequent updates",
    )
    home.add_argument(
        "--with-home",
        dest="home_enabled",
        action="store_true",
        help="Restore the standard Home entry",
    )
    comments = cmd.add_mutually_exclusive_group()
    comments.add_argument(
        "--without-comments",
        dest="comments_enabled",
        action="store_false",
        default=None,
        help="Hide the standard comments entry; preserve on subsequent updates",
    )
    comments.add_argument(
        "--with-comments",
        dest="comments_enabled",
        action="store_true",
        help="Restore the standard comments entry",
    )
    tags = cmd.add_mutually_exclusive_group()
    tags.add_argument("--tags", help="Comma-separated tags (English or Chinese comma)")
    tags.add_argument("--clear-tags", action="store_true", help="Remove all tags")
    cmd.add_argument("--description")
    cmd.add_argument("--preview", type=Path, help="Local webpage screenshot (PNG/JPEG/WebP)")
    cmd.add_argument(
        "--operation-id", type=uuid.UUID, help="Reuse this ID after an uncertain result"
    )
    cmd.add_argument(
        "--check", action="store_true", help="Validate locally; no registration or upload"
    )


def legacy_parser():
    root = argparse.ArgumentParser(prog="litepage")
    server_option(root)
    commands = subparsers(root, dest="command")
    litepage_referrals.commands(commands)
    litepage_db.commands(commands)
    commands.add_parser(
        "update-version", help="Update this installation from the official Skill release"
    )
    read = commands.add_parser(
        "read", help="Read a LightPage work or a public web page as Markdown"
    )
    read.add_argument("url")
    read.add_argument("--read-id", type=uuid.UUID, default=None)
    read.add_argument("--cursor", default=None)
    read.add_argument("--max-bytes", type=read_size, default=65536, metavar="1-262144")
    read.add_argument("--source", action="store_true", help="Read the original LightPage file")
    read.add_argument(
        "--hosted", action="store_true", help="Read a work on an isolated LightPage domain"
    )
    capabilities = commands.add_parser(
        "capabilities", help="Discover platform capabilities and read integration instructions"
    )
    capabilities.add_argument("name", nargs="?")
    litepage_mail.commands(commands)
    litepage_comments.commands(commands)
    litepage_access.commands(commands)
    profile = commands.add_parser("profile", help="Read public profiles or update your own profile")
    profile_commands = subparsers(profile, dest="profile_command")
    show_profile = profile_commands.add_parser(
        "show", help="Read profile and public work statistics"
    )
    show_profile.add_argument("--uid", type=profile_uid, help="Omit for your own profile")
    works_profile = profile_commands.add_parser(
        "works", help="Read one page of public work summaries"
    )
    works_profile.add_argument("--uid", type=profile_uid, help="Omit for your own public works")
    works_profile.add_argument("--limit", type=profile_limit, default=10, metavar="1-20")
    works_profile.add_argument("--cursor", type=profile_cursor)
    edit_profile = profile_commands.add_parser("update")
    name = edit_profile.add_mutually_exclusive_group()
    name.add_argument(
        "--name", "--nickname", dest="name", help="Display name, at most 80 characters"
    )
    name.add_argument("--reset-name", action="store_true", help="Use provider display name again")
    avatar = edit_profile.add_mutually_exclusive_group()
    avatar.add_argument("--avatar-url", help="Public HTTPS image URL")
    avatar.add_argument("--reset-avatar", action="store_true", help="Use provider avatar again")
    edit_profile.add_argument(
        "--signature", help="Profile signature, at most 160 characters; empty clears"
    )
    edit_profile.add_argument(
        "--revision", type=int, help="Expected profile revision; omit to read current profile"
    )
    for name in ("publish", "update"):
        cmd = commands.add_parser(name)
        publish_arguments(cmd, update=name == "update")
    tags = commands.add_parser("tags", help="Change tags without uploading content")
    tags.add_argument("site_id", type=uuid.UUID)
    choice = tags.add_mutually_exclusive_group(required=True)
    choice.add_argument("--tags")
    choice.add_argument("--clear", action="store_true")
    tags.add_argument("--revision", type=int)
    status = commands.add_parser("status")
    status.add_argument("site_id", type=uuid.UUID)
    listing = commands.add_parser("list")
    listing.add_argument("--limit", type=int, choices=range(1, 51), default=10, metavar="1-50")
    listing.add_argument("--cursor")
    listing.add_argument("--filter", help="Filter owned works by title")
    filters = listing.add_mutually_exclusive_group()
    filters.add_argument("--tag", help="Filter by a single exact tag")
    filters.add_argument("--untagged", action="store_true")
    analytics = commands.add_parser("analytics", help="Read owned works' visit statistics")
    analytics.add_argument("site_id", type=uuid.UUID, nargs="?", help="Omit for all owned works")
    analytics.add_argument("--days", type=int, choices=range(1, 31), default=7, metavar="1-30")
    feedback = commands.add_parser("feedback", help="Contact the LitePage maintainer without login")
    message = feedback.add_mutually_exclusive_group(required=True)
    message.add_argument("--text", help="Feedback body, at most 5000 characters")
    message.add_argument("--text-file", type=Path, help="UTF-8 feedback file")
    feedback.add_argument("--work-url", help="Optional related work URL")
    feedback.add_argument("--contact", help="Optional, unverified reply contact")
    feedback.add_argument(
        "--operation-id", type=uuid.UUID, help="Reuse this ID after an uncertain result"
    )
    visibility = commands.add_parser("visibility")
    visibility.add_argument("site_id", type=uuid.UUID)
    visibility.add_argument("value", choices=["public", "private"])
    visibility.add_argument("--revision", type=int, required=True)
    password = commands.add_parser("password", help="Set, change or remove sharing password")
    password.add_argument("site_id", type=uuid.UUID)
    choice = password.add_mutually_exclusive_group(required=True)
    choice.add_argument("--password-file", type=Path)
    choice.add_argument("--remove", action="store_true")
    password.add_argument(
        "--revision", type=int, help="Expected revision; omit to read current site status"
    )
    unpublish = commands.add_parser("unpublish")
    unpublish.add_argument("site_id", type=uuid.UUID)
    unpublish.add_argument("--revision", type=int, required=True)
    deletion = commands.add_parser(
        "delete",
        help="Preview one permanent deletion; confirm only after the user's second approval",
    )
    deletion.add_argument("site_id", type=uuid.UUID)
    deletion.add_argument(
        "--confirm-token",
        help="Token from this work's preview; supply only after explicit user confirmation",
    )
    login = commands.add_parser("login")
    login.add_argument("--wechat", action="store_true", required=True)
    login.add_argument("--force", action="store_true")
    commands.add_parser("bind-wechat")
    commands.add_parser("logout")
    return root


def command_choices(parser):
    # argparse exposes a subparser's name-to-parser mapping on its action.
    return next(
        action.choices
        for action in parser._actions
        if isinstance(action, argparse._SubParsersAction)
    )


class CommandParser(argparse.ArgumentParser):
    def __init__(self, legacy, **kwargs):
        super().__init__(**kwargs)
        self.legacy = legacy
        self.legacy_commands = command_choices(legacy)
        self.prefix_parser = argparse.ArgumentParser(prog=self.prog, add_help=False)
        server_option(self.prefix_parser)
        self.prefix_parser.add_argument("tokens", nargs=argparse.REMAINDER)

    def parse_args(self, args=None, namespace=None):
        args = sys.argv[1:] if args is None else list(args)
        prefix, unknown = self.prefix_parser.parse_known_args(args)
        command, *tail = prefix.tokens or [None]
        if command == "work" and tail[:1] == ["viewed"] and not unknown:
            # Compatibility for the previously prepared, unpublished Skill build.
            prefix_args = args[: len(args) - len(prefix.tokens)]
            options = [
                "--title" + item[len("--filter") :]
                if item == "--filter" or item.startswith("--filter=")
                else item
                for item in tail[1:]
            ]
            args = [*prefix_args, "work", "filter", "--scope", "viewed", *options]
        primary = command_choices(self)
        secondary = tail[0] if tail else None
        legacy_only = command in self.legacy_commands and command not in primary
        if command in {"publish", "capabilities", "db"}:
            nested = command_choices(primary[command])
            # Legacy publish accepts a file path, capabilities accepts a bare name,
            # and db accepts its old three-token command paths.
            if secondary not in nested and secondary not in {"-h", "--help"}:
                legacy_only = command != "db" or secondary in {"schema", "operation"}
        if legacy_only and not unknown:
            return self.legacy.parse_args(args, namespace)
        return super().parse_args(args, namespace)


def parser():
    legacy = legacy_parser()
    old = command_choices(legacy)
    root = CommandParser(
        legacy,
        prog="litepage",
        description="轻页 LightPage · 发布、阅读与管理作品",
    )
    server_option(root)
    commands = subparsers(root, title="命令", metavar="命令", parser_class=argparse.ArgumentParser)

    def group(name, help_text, **kwargs):
        child = commands.add_parser(name, help=help_text, description=help_text, **kwargs)
        return subparsers(child, title="子命令", metavar="子命令")

    def leaf(target, name, parent, help_text=None, **defaults):
        options = {"help": help_text, "description": help_text} if help_text else {}
        child = target.add_parser(name, parents=[parent], add_help=False, **options)
        child.set_defaults(**defaults)

    publishing = group("publish", "发布新作品或设置已发布作品的可见范围")
    create = publishing.add_parser("create", help="发布本地文件或静态目录")
    publish_arguments(create, canonical=True)
    create.set_defaults(command="publish")
    visibility = publishing.add_parser("visibility", help="修改可见范围和分享密码")
    visibility.set_defaults(command="publish-visibility")
    visibility.add_argument("site_id", type=uuid.UUID)
    visibility.add_argument("value", choices=VISIBILITY_MODES + ("private", "team"))
    visibility.add_argument("--revision", type=int, required=True)
    visibility.add_argument("--team", type=litepage_teams.team_reference)
    visibility.add_argument("--access-method", choices=("link", "password"))
    visibility.add_argument("--password-file", type=Path)
    discovery = visibility.add_mutually_exclusive_group()
    discovery.add_argument("--discoverable", dest="discoverable", action="store_true")
    discovery.add_argument("--unlisted", dest="discoverable", action="store_false")
    visibility.set_defaults(discoverable=None)
    leaf(commands, "read", old["read"], "阅读轻页作品或公开网页", command="read")

    work = group(
        "work",
        "管理已有作品",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "访问权限\n"
            "  access-requests     列出访问申请\n"
            "  access-request      查看一条申请\n"
            "  access-approve      批准申请\n"
            "  access-reject       拒绝申请\n"
            "  access-grants       查看已授权账号\n"
            "  access-grant        为指定账号授权\n"
            "  access-revoke       撤销指定账号的授权"
        ),
    )
    for name, description in (
        ("list", "列出我的作品"),
        ("status", "查看作品状态和修订号"),
        ("tags", "修改作品标签"),
        ("analytics", "查看访问统计"),
        ("author", "按作品链接找作者"),
        ("unpublish", "下架作品"),
        ("delete", "预览单篇永久删除，二次确认后执行"),
    ):
        leaf(work, name, old[name], description, command=name)
    search = work.add_parser(
        "filter",
        help="查找当前有权限的轻页作品",
        description="标题、范围和作者条件同时生效。默认查找公开、本人、已看且仍可访问、或已获授权的作品。",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "示例\n"
            "  lightpage work filter --title 周报\n"
            "  lightpage work filter --scope viewed --author abc123def4\n"
            "  继续查询时沿用相同条件并传 --cursor。next_cursor 为 null 表示结束。"
        ),
    )
    search.add_argument("keyword", nargs="?", help="作品标题关键词")
    search.add_argument(
        "--title", dest="title_filter", metavar="TEXT", help="按标题字面包含匹配，不区分大小写"
    )
    search.add_argument(
        "--scope",
        choices=("all", "mine", "public", "viewed"),
        default="all",
        help="all 全部（默认），mine 自己的，public 全站公开，viewed 看过的其他人的",
    )
    search.add_argument("--author", metavar="UID", help="按作者 UID 筛选")
    search.add_argument("--limit", type=int, choices=range(1, 21), default=10, metavar="1-20")
    search.add_argument("--cursor", help="上一页返回的 next_cursor")
    search.set_defaults(command="work-filter")
    update = work.add_parser("update", help="更新原链接上的内容")
    publish_arguments(update, update=True, canonical=True)
    update.set_defaults(command="update")
    access = command_choices(old["access"])
    for name in ("requests", "request", "approve", "reject", "grants", "grant", "revoke"):
        leaf(work, "access-" + name, access[name], command="access", access_command=name)

    account = group("account", "登录、认领作品、退出和更新 Skill")
    for name, previous, description in (
        ("login", "login", "扫码登录微信账号"),
        ("claim", "bind-wechat", "用微信认领匿名发布的作品"),
        ("logout", "logout", "退出当前设备"),
        ("update-version", "update-version", "从官方发行渠道更新当前 Skill"),
    ):
        leaf(account, name, old[previous], description, command=previous)

    def existing_group(name, description, destination, descriptions):
        actions = group(name, description)
        previous = command_choices(old[name])
        for action, help_text in descriptions:
            leaf(
                actions, action, previous[action], help_text, command=name, **{destination: action}
            )
        return actions

    existing_group(
        "profile",
        "查看主页和公开作品，编辑自己的资料",
        "profile_command",
        (("show", "查看个人主页"), ("works", "列出公开作品"), ("update", "编辑自己的资料")),
    )
    mail = existing_group(
        "mail",
        "收发站内信，或联系轻页维护者",
        "mail_command",
        (
            ("inbox", "查看收件箱"),
            ("sent", "查看已发送"),
            ("contacts", "查找联系人"),
            ("status", "查看站内信状态"),
            ("read", "读取信件"),
            ("send", "发送站内信"),
            ("reply", "回复站内信"),
        ),
    )
    leaf(mail, "feedback", old["feedback"], "向轻页维护者反馈，无需登录", command="feedback")
    existing_group(
        "comments",
        "查看和公开回复作品评论",
        "comment_command",
        (("list", "列出作品评论"), ("read", "读取评论或回复"), ("reply", "公开回复评论")),
    )

    leaf(
        commands,
        "notices",
        access["notices"],
        "查看待办通知",
        command="access",
        access_command="notices",
    )
    capabilities = group("capabilities", "查找平台能力、接入说明及推广操作")
    listing = capabilities.add_parser("list", help="浏览平台能力目录")
    listing.set_defaults(command="capabilities", name=None)
    detail = capabilities.add_parser("show", help="查看某项能力和接入说明")
    detail.add_argument("name")
    detail.set_defaults(command="capabilities")
    for name, description in (
        ("link", "获取平台或作品的推广链接"),
        ("links", "查看已有推广链接"),
        ("configure", "开启或暂停作品推广"),
        ("report", "查看推广报告"),
        ("source", "记录安装来源"),
        ("status", "查看本地安装来源状态"),
    ):
        leaf(
            capabilities,
            "referral-" + name,
            command_choices(old["referral"])[name],
            description,
            command="referral",
            referral_command=name,
        )

    db = group("db", "申请和管理 LightPage 数据库")
    database = command_choices(old["db"])
    for name, description in (
        ("list", "列出已分配的数据库"),
        ("apply", "申请数据库"),
        ("status", "查看数据库或付费申请的状态"),
        ("execute", "以作者身份执行一次 SQL"),
        ("destroy", "发起需要微信确认的数据库销毁，或查看进度"),
        ("bind-work", "授权作品使用已登记的数据库操作"),
        ("work-binding", "读取作品已获的数据库授权"),
        ("unbind-work", "撤销作品的数据库授权"),
    ):
        leaf(db, name, database[name], description, command="db", db_command=name)
    leaf(
        db,
        "apply-table",
        command_choices(database["schema"])["apply"],
        "在已分配的库中建表",
        command="db",
        db_command="schema",
        schema_command="apply",
    )
    leaf(
        db,
        "apply-operation",
        command_choices(database["operation"])["apply"],
        "登记网页可调用的操作",
        command="db",
        db_command="operation",
        operation_command="apply",
    )
    litepage_teams.commands(commands)
    return root


def ensure_identity(api):
    with api.store.lock():
        saved = api.store.load()
    if saved is None:
        api.native_login(socket.gethostname(), mode="anonymous", agent="轻页创作者")
        print("已创建匿名轻页身份：请保留本机凭证；绑定微信后可跨设备恢复。", file=sys.stderr)
    else:
        receipt = litepage_referrals.pending(api)
        if receipt:
            result = api.request(
                "POST",
                "/v1/hosting/referrals/source",
                authenticated=True,
                json=litepage_referrals.fields(receipt),
            )
            litepage_referrals.acknowledge(api, receipt, result["status"])


def claim_handoff(api, creator):
    """Add a private local image without extra API calls or authorization polling."""
    if creator.get("status") != "awaiting_wechat":
        return creator
    uri = creator.get("claim_url", "")
    try:
        if not isinstance(uri, str) or len(uri) > 2048:
            raise ValueError("Invalid claim URL")
        target = urlparse(uri)
        if (
            target.scheme != "https"
            or not target.hostname
            or target.username
            or target.password
            or target.query
            or target.fragment
            or not re.fullmatch(
                r"/connect/(?:[a-z0-9]{10}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})",
                target.path,
            )
        ):
            raise ValueError("Invalid claim URL")
        path = create_login_qr(uri, directory=api.store.path.parent)
    except (OSError, RuntimeError, ValueError):
        # Upload is already complete; a local image failure must not cause re-upload.
        return {**creator, "qr_error": "二维码生成失败，请打开认领页扫码；无需重新发布作品。"}
    return {**creator, "qr_path": str(path.resolve())}


def read_password(path, *, allow_empty=False):
    if path is None:
        return None
    if path.stat().st_size > 1024:
        raise RuntimeError("Password file is too large")
    value = path.read_text(encoding="utf-8").rstrip("\r\n")
    if allow_empty and value == "":
        return None
    if not 4 <= len(value) <= 128 or any(ord(c) < 32 for c in value):
        raise RuntimeError("Password must contain 4–128 characters without control characters")
    return value


def sharing_hint(result):
    if result.get("sdk_diagnostics"):
        return "发布检查未通过，作品仅所有者可见。请按 sdk_diagnostics 修改并上传新版本。"
    if result.get("sdk_visibility_reset"):
        return "新版本已通过发布检查，当前仅所有者可见。请重新设置分享范围。"

    if result.get("audience") == "team":
        return "团队可见，只有通过成员身份验证的访客可以访问。"

    if result.get("sharing") == "onlyme":
        return "作品仅所有者可见，不可分享，访客不能申请访问。"
    if result.get("sharing") == "approval":
        return "作品需要发布者授权；访客微信登录后主动申请，获批账号可访问，转发链接不会转移权限。"
    if result.get("password_protected"):
        return "作品已设置密码保护，访客需输入密码读取，不在轻页首页展示。可在作品管理中更换或移除密码。"
    if result.get("visibility") == "private":
        return "作品为仅链接访问（private），持有链接的人可直接读取，不在轻页首页展示。可改为 public，让作品在首页被发现；也可设置密码，要求访客输入密码后读取。"
    if result.get("visibility") == "public":
        return "作品为公开展示（public），可在轻页首页被发现，持有链接的人可直接读取。可改为 private 停止首页展示；如需保护内容，可设为 private 并设置密码。"
    return None


def publish(api, args):
    page_kind = getattr(args, "page_kind", None)
    team_id = getattr(args, "team_id", None)
    if (args.sharing == "team") != (team_id is not None):
        raise ValueError("Use --visibility team with --team TEAM_CODE")
    sharing = {"team": None, "private": "onlyme"}.get(args.sharing, args.sharing)
    tags = [] if args.clear_tags else parse_tags(args.tags) if args.tags is not None else None
    password = read_password(args.password_file)
    if args.password_file and args.source.is_dir():
        try:
            args.password_file.resolve().relative_to(args.source.resolve())
        except ValueError:
            pass
        else:
            raise RuntimeError("Keep the password file outside the uploaded directory")
    if args.description is not None and len(args.description) > 240:
        raise RuntimeError("Description must be at most 240 characters")
    data, summary = bundle(args.source, args.preview)
    options = {
        k: v
        for k, v in {
            "tags": tags,
            "home_enabled": args.home_enabled,
            "comments_enabled": args.comments_enabled,
            "sharing": sharing,
            "team_id": str(team_id) if team_id else None,
            "visibility": args.visibility,
            "description": args.description,
            "preview_path": "litepage-preview.webp" if args.preview else None,
        }.items()
        if v is not None
    }
    if page_kind:
        if options or args.title is not None or args.password_file is not None:
            raise ValueError("Use --as with an HTML bundle and optional --check or --operation-id")
        if summary["entrypoint"] != "index.html":
            raise ValueError("A custom page requires index.html")
        options["page_kind"] = page_kind
    if args.check:
        return {
            "status": "checked",
            **summary,
            **({"tags": tags} if tags is not None else {}),
            **({"page": page_kind} if page_kind else {}),
        }
    if summary["review"]["findings"]:
        print(json.dumps({"event": "prepublish_review", **summary["review"]}), file=sys.stderr)
    if page_kind == "manage":
        with api.store.lock():
            if api.store.load() is None:
                raise RuntimeError(
                    "Sign in using account login before publishing a management page"
                )
    else:
        ensure_identity(api)
    if options or password is not None:
        features = api.request("GET", "/v1/hosting/usage", authenticated=True).get(
            "publishing_features", []
        )
        feature_keys = {"preview_path": "preview", "page_kind": "custom_pages"}
        required = {feature_keys.get(k, k) for k in options}
        if password is not None:
            required.add("password")
        if not required.issubset(features):
            raise RuntimeError(
                "Server does not support the requested publishing options; no files uploaded"
            )
    source = str(args.source.expanduser().absolute())
    site_arg = str(args.site_id) if args.command == "update" else None
    key = hashlib.sha256(
        json.dumps(
            [api.server, args.command, source, site_arg, *([page_kind] if page_kind else [])]
        ).encode()
    ).hexdigest()
    journal = api.store.path.parent / f"publish-{key}.json"
    current = (
        api.request("GET", f"/v1/hosting/sites/{site_arg}", authenticated=True)
        if site_arg
        else None
    )
    with api.store.lock():
        if journal.is_symlink():
            raise RuntimeError("Publish journal must not be a symlink")
        previous = json.loads(journal.read_text()) if journal.exists() else None
        if args.operation_id:
            receipt_path = api.store.path.parent / f"operation-{args.operation_id}.json"
            if receipt_path.is_symlink():
                raise RuntimeError("Operation receipt must not be a symlink")
            previous = json.loads(receipt_path.read_text()) if receipt_path.exists() else None
        elif previous and previous.get("complete"):
            previous = None
        if previous:
            if (
                previous["server"] != api.server
                or previous["sha256"] != summary["sha256"]
                or previous["requested_title"] != args.title
                or previous["source"] != source
                or previous["target"] != site_arg
                or previous.get("options", {}) != options
            ):
                raise RuntimeError(
                    "Pending operation differs; restore the original files/title or explicitly choose a new --operation-id"
                )
            record = previous
        else:
            record = {
                "server": api.server,
                "source": source,
                "target": site_arg,
                "site_id": site_arg or str(uuid.uuid4()),
                "deployment_id": str(args.operation_id or uuid.uuid4()),
                "expected_revision": current["revision"] if current else 0,
                "title": args.title or (current["title"] if current else args.source.stem),
                "requested_title": args.title,
                "options": options,
                "sha256": summary["sha256"],
                "complete": False,
            }
        receipt_path = api.store.path.parent / f"operation-{record['deployment_id']}.json"
        atomic_json(journal, record)
        atomic_json(receipt_path, record)
    print(
        json.dumps(
            {
                "event": "publish_operation",
                "operation_id": record["deployment_id"],
                **({"page": page_kind} if page_kind else {"site_id": record["site_id"]}),
            }
        ),
        file=sys.stderr,
    )
    if page_kind:
        result = api.request(
            "PUT",
            f"/v1/hosting/pages/{page_kind}/deployments/{record['deployment_id']}",
            authenticated=True,
            content=data,
            headers={"Content-Type": "application/zip"},
        )
        if (
            result.get("page") != page_kind
            or result.get("deployment_id") != record["deployment_id"]
        ):
            raise RuntimeError("Server did not confirm the requested page deployment")
        record["complete"] = True
        with api.store.lock():
            atomic_json(receipt_path, record)
            atomic_json(journal, record)
        return result
    deployment_route = "team-deployments" if team_id else "deployments"
    result = api.request(
        "PUT",
        f"/v1/hosting/sites/{record['site_id']}/{deployment_route}/{record['deployment_id']}",
        authenticated=True,
        content=data,
        headers={
            "Content-Type": "application/zip",
            **(
                {"X-LitePage-Password": base64.b64encode(password.encode("utf-8")).decode("ascii")}
                if password is not None
                else {}
            ),
        },
        params={
            "title": record["title"],
            "expected_revision": record["expected_revision"],
            **{
                k: json.dumps(v, ensure_ascii=False) if k == "tags" else v
                for k, v in record.get("options", {}).items()
            },
        },
    )
    if (
        tags is not None
        and result.get("tags") != tags
        and result.get("deployment_id") == record["deployment_id"]
    ):
        raise RuntimeError("Server did not confirm requested tags; read status before retrying")
    sdk_policy = result.get("sdk_diagnostics") or result.get("sdk_visibility_reset")
    if result.get("deployment_id") == record["deployment_id"]:
        if sdk_policy:
            if (
                result.get("sharing") != "onlyme"
                or result.get("audience") not in {None, "private"}
                or result.get("password_protected")
            ):
                raise RuntimeError("Server did not confirm SDK visibility protection")
        elif team_id and (
            result.get("audience") != "team"
            or str(team_id) not in (result.get("team_id"), result.get("team_code"))
        ):
            raise RuntimeError("Server did not confirm team access; do not share the URL")
        elif password is not None and not result.get("password_protected"):
            raise RuntimeError("Server did not confirm password protection; do not share the URL")
    if result["status"] == "ready" and result["deployment_id"] == record["deployment_id"]:
        if (
            record.get("options", {}).get("sharing") == "onlyme"
            and result.get("sharing") != "onlyme"
        ):
            raise RuntimeError("Server did not confirm owner-only access; do not share the URL")
        # Fresh unauthenticated connection: never leak platform credentials to uploaded HTML.
        probe_url = result.get("content_url") or result["url"]
        url = urlparse(probe_url)
        if (
            url.scheme != "https"
            or url.username
            or not url.hostname
            or not (
                re.fullmatch(r"/p/[a-z0-9]{8}/", url.path)
                or url.path == f"/p/{uuid.UUID(record['site_id']).hex}/"
            )
            or url.query
            or url.fragment
        ):
            raise RuntimeError("Server returned an invalid content URL")
        try:
            with transport.Client(timeout=15, follow_redirects=False) as visitor:
                response = visitor.head(probe_url)
            if result.get("audience") == "team":
                if (
                    response.status_code != 303
                    or response.headers.get("x-litepage-team-protected") != "1"
                ):
                    raise RuntimeError("Team protection was not verified; do not share the URL")
            elif result.get("sharing") == "onlyme":
                if (
                    response.status_code not in (303, 404)
                    or response.headers.get("x-litepage-onlyme-protected") != "1"
                ):
                    raise RuntimeError(
                        "Owner-only protection was not verified; do not share the URL"
                    )
            elif result.get("sharing") == "approval":
                if (
                    response.status_code != 303
                    or response.headers.get("x-litepage-approval-protected") != "1"
                ):
                    raise RuntimeError("Approval protection was not verified; do not share the URL")
            elif result.get("password_protected"):
                if (
                    response.status_code != 303
                    or response.headers.get("x-litepage-password-protected") != "1"
                ):
                    raise RuntimeError("Password protection was not verified at the public URL")
            elif (
                response.status_code != 200
                or response.headers.get("x-litepage-sha256") != summary["entry_sha256"]
            ):
                raise RuntimeError(
                    "Published files are not yet verified at the public URL; use status or retry this operation ID"
                )
        except transport.TransportError:
            raise RuntimeError(
                "Upload committed but public access could not be verified; retry the same operation ID"
            ) from None
    elif result["deployment_id"] != record["deployment_id"]:
        result["status"] = "superseded"
    record["complete"] = True
    with api.store.lock():
        atomic_json(receipt_path, record)
        atomic_json(journal, record)
    if summary["entrypoint"] in {"index.md", "index.txt"}:
        result["source_url"] = result["url"] + summary["entrypoint"]
    if summary["external_resources"]:
        result["warning"] = (
            "External resources remain external; their availability is not guaranteed by hosting"
        )
    if result.get("status") == "ready" and result.get("deployment_id") == record["deployment_id"]:
        hint = sharing_hint(result)
        if hint:
            result["sharing_hint"] = hint
    if "creator" in result:
        result["creator"] = claim_handoff(api, result["creator"])
    return result


def change_access_policy(api, args):
    password = read_password(args.password_file)
    audience = {
        "team": "team",
        "private": "private",
        "onlyme": "private",
        "approval": "approved",
    }.get(args.value, "public")
    if (audience == "team") != (args.team is not None):
        raise ValueError("Use team visibility with --team TEAM_CODE")
    method = args.access_method or ("password" if args.value == "password" or password else "link")
    discoverable = args.discoverable
    if discoverable is None:
        discoverable = args.value == "public" and method == "link"
    return api.request(
        "PUT",
        "/v1/hosting/sites/{}/access-policy".format(args.site_id),
        authenticated=True,
        json={
            "audience": audience,
            "team_id": str(args.team) if args.team else None,
            "access_method": method,
            "discoverable": discoverable,
            "password": password,
            "expected_revision": args.revision,
        },
    )


def change_legacy_sharing(api, args, password):
    if password is not None and args.value != "password":
        raise RuntimeError("Passwords require password sharing")
    return api.request(
        "PUT",
        "/v1/hosting/sites/{}/sharing".format(args.site_id),
        authenticated=True,
        json={"sharing": args.value, "password": password, "expected_revision": args.revision},
    )


def execute(api, args):
    if args.command == "work-filter":
        if args.keyword is not None and args.title_filter is not None:
            raise RuntimeError("Give the title keyword once")
        keyword = args.keyword if args.keyword is not None else args.title_filter
        return api.request(
            "GET",
            "/v1/hosting/works/filter",
            authenticated=args.scope != "public",
            params={
                "limit": args.limit,
                "scope": args.scope,
                **({"q": keyword} if keyword is not None else {}),
                **({"author": args.author} if args.author else {}),
                **({"cursor": args.cursor} if args.cursor else {}),
            },
        )
    if args.command == "team":
        return litepage_teams.execute(api, args)
    if args.command == "publish-visibility":
        return change_access_policy(api, args)
    if args.command == "db":
        return litepage_db.execute(api, args)
    if args.command == "referral":
        return litepage_referrals.execute(api, args, ensure_identity)
    if args.command == "profile":
        if args.profile_command in {"show", "works"}:
            own = None
            uid = args.uid
            if uid is None:
                try:
                    own = api.request(
                        "GET", "/v1/hosting/profile", authenticated=True, response_limit=65536
                    )
                except APIError as error:
                    if error.error.get("code") == "login_required":
                        raise APIError(
                            401,
                            {
                                "code": "login_required",
                                "message": "Run lightpage account login --wechat, or supply --uid",
                            },
                        ) from None
                    raise
                uid = own.get("uid")
                if not isinstance(uid, str) or not re.fullmatch(r"[a-z0-9]{10}", uid):
                    raise RuntimeError("Server returned no valid profile UID; upgrade the server")
            path = "/v1/hosting/profiles/" + uid
            if args.profile_command == "show":
                result = api.request("GET", path, response_limit=65536)
                if own is not None:
                    result.update(own)
                return result
            params = {"limit": args.limit}
            if args.cursor is not None:
                params["cursor"] = args.cursor
            result = api.request("GET", path + "/works", params=params, response_limit=524288)
            result["uid"] = uid
            return result
        changes = {}
        if args.name is not None:
            if not args.name.strip() or len(args.name) > 80:
                raise ValueError("Name must contain 1–80 characters")
            changes["name"] = args.name
        elif args.reset_name:
            changes["name"] = None
        if args.avatar_url is not None:
            parsed = urlparse(args.avatar_url)
            if (
                parsed.scheme != "https"
                or not parsed.hostname
                or parsed.username
                or parsed.password
                or parsed.fragment
                or len(args.avatar_url) > 2048
            ):
                raise ValueError("Avatar must be a public HTTPS image URL")
            changes["avatar_url"] = args.avatar_url
        elif args.reset_avatar:
            changes["avatar_url"] = None
        if args.signature is not None:
            if len(args.signature) > 160:
                raise ValueError("Signature must contain at most 160 characters")
            changes["signature"] = args.signature
        if not changes:
            raise ValueError("Supply a name, avatar or signature change")
        revision = args.revision
        if revision is None:
            revision = api.request("GET", "/v1/hosting/profile", authenticated=True)["revision"]
        return api.request(
            "PATCH",
            "/v1/hosting/profile",
            authenticated=True,
            json={"expected_revision": revision, **changes},
        )
    if args.command == "read":
        parsed = urlparse(args.url)
        origin = urlparse(api.server)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
        ):
            raise ValueError("Read a public HTTP(S) page or a LightPage work URL")
        same_origin = parsed.hostname == origin.hostname and (parsed.port or 443) == (
            origin.port or 443
        )
        hosted = args.hosted or (same_origin and parsed.path.startswith("/p/"))
        if not hosted:
            if args.cursor or args.read_id or args.source:
                raise ValueError("--cursor, --read-id and --source apply only to LightPage works")
            return api.request(
                "POST",
                "/v1/hosting/read-web",
                json={"url": parsed._replace(fragment="").geturl(), "max_bytes": args.max_bytes},
            )
        if parsed.scheme != "https" or not parsed.path.startswith("/p/"):
            raise ValueError("Read a LightPage HTTPS work URL")
        if same_origin:
            parsed = parsed._replace(netloc=origin.netloc)
        if re.fullmatch(r"/p/(?:[a-z0-9]{8}|[0-9a-f]{32})", parsed.path):
            parsed = parsed._replace(path=parsed.path + "/")
        if args.cursor and not args.read_id:
            raise ValueError("Continue a read with the original --read-id")
        with api.store.lock():
            path = api.store.path.with_name("visitor-" + api.store.account + ".json")
            if path.is_symlink():
                raise RuntimeError("Visitor config must not be a symlink")
            if path.exists():
                visitor = json.loads(path.read_text())["id"]
                uuid.UUID(visitor)
            else:
                visitor = str(uuid.uuid4())
                atomic_json(path, {"id": visitor})
        return api.request(
            "GET",
            "/v1/hosting/read",
            authenticated=bool(api.store.load()),
            params={
                "url": parsed.geturl(),
                "visitor_id": visitor,
                "read_id": str(args.read_id or uuid.uuid4()),
                "max_bytes": args.max_bytes,
                "cursor": args.cursor,
                **({"prefer_markdown": "true"} if not args.source else {}),
            },
        )

    if args.command == "tags":
        tags = [] if args.clear else parse_tags(args.tags)
        path = f"/v1/hosting/sites/{args.site_id}"
        revision = args.revision
        if revision is None:
            revision = api.request("GET", path, authenticated=True)["revision"]
        return api.request(
            "PUT",
            path + "/tags",
            authenticated=True,
            json={"tags": tags, "expected_revision": revision},
        )
    if args.command == "capabilities":
        from urllib.parse import quote

        path = "/v1/hosting/capabilities"
        if args.name:
            path += "/" + quote(args.name, safe="")
        return api.request("GET", path, authenticated=False)
    if args.command == "access":
        return litepage_access.execute(api, args)
    if args.command == "sharing":
        return change_legacy_sharing(api, args, read_password(args.password_file))
    if args.command == "comments":
        return litepage_comments.execute(api, args)
    if args.command in {"author", "mail"}:
        return litepage_mail.execute(api, args, ensure_identity)
    if args.command == "feedback":
        return submit_feedback(api, args)
    if args.command in {"publish", "update"}:
        return publish(api, args)
    if args.command == "password":
        password = read_password(args.password_file, allow_empty=True)
        path = f"/v1/hosting/sites/{args.site_id}"
        revision = args.revision
        if revision is None:
            revision = api.request("GET", path, authenticated=True)["revision"]
        return api.request(
            "PUT",
            path + "/password",
            authenticated=True,
            json={"password": password, "expected_revision": revision},
        )
    if args.command == "visibility":
        return api.request(
            "PUT",
            f"/v1/hosting/sites/{args.site_id}/visibility",
            authenticated=True,
            json={"visibility": args.value, "expected_revision": args.revision},
        )
    if args.command == "login":
        return api.native_login(socket.gethostname(), mode="wechat", force=args.force)
    if args.command == "bind-wechat":
        return api.native_login(socket.gethostname(), binding=True)
    if args.command == "logout":
        result = api.request("DELETE", "/v1/hosting/device", authenticated=True)
        with api.store.lock():
            api.store.delete()
        return result
    if args.command == "status":
        return api.request("GET", f"/v1/hosting/sites/{args.site_id}", authenticated=True)
    if args.command == "unpublish":
        return api.request(
            "PUT",
            f"/v1/hosting/sites/{args.site_id}/unpublish",
            authenticated=True,
            json={"expected_revision": args.revision},
        )
    if args.command == "delete":
        path = f"/v1/hosting/sites/{args.site_id}"
        if args.confirm_token is None:
            return api.request("GET", path + "/delete-confirmation", authenticated=True)
        if not 1 <= len(args.confirm_token) <= 1024:
            raise RuntimeError("Use the confirmation token from this work's preview")
        return api.request(
            "DELETE",
            path,
            authenticated=True,
            json={"confirmation_token": args.confirm_token},
        )
    if args.command == "analytics":
        path = (
            f"/v1/hosting/sites/{args.site_id}/analytics"
            if args.site_id
            else "/v1/hosting/analytics"
        )
        return api.request("GET", path, authenticated=True, params={"days": args.days})
    return api.request(
        "GET",
        "/v1/hosting/sites",
        authenticated=True,
        params={
            "limit": args.limit,
            **({"cursor": args.cursor} if args.cursor else {}),
            **({"tag": exact_tag(args.tag)} if args.tag is not None else {}),
            **({"untagged": "true"} if args.untagged else {}),
            **({"q": args.filter} if args.filter is not None else {}),
        },
    )


def main():
    args = parser().parse_args()
    if args.command == "update-version":
        try:
            print(json.dumps(litepage_update.update(), ensure_ascii=False))
        except (RuntimeError, OSError, ValueError) as exc:
            print(
                json.dumps({"error": {"code": "skill_update_failed", "message": str(exc)}}),
                file=sys.stderr,
            )
            raise SystemExit(1) from None
        return
    server = args.server.rstrip("/")
    origin = urlparse(server)
    if (
        origin.scheme != "https"
        or not origin.hostname
        or origin.username
        or origin.password
        or origin.path
        or origin.query
        or origin.fragment
    ):
        print(
            json.dumps({"error": {"code": "invalid_server", "message": "Use an HTTPS API origin"}}),
            file=sys.stderr,
        )
        raise SystemExit(1)
    api = None
    try:
        store = credential_store(server, os.getenv("LITEPAGE_CONFIG_DIR", "~/.config/litepage"))
        api = LitePageAPI(server, store)
        result = execute(api, args)
        result = notice_output(result, api)
        if args.command == "mail" and args.mail_command == "inbox":
            result = litepage_mail.inbox_output(result, include_read=args.all)
        print(json.dumps(result, ensure_ascii=False))
    except APIError as exc:
        print(
            json.dumps(
                notice_output(
                    {"error": exc.error, **({"notice": exc.notice} if exc.notice else {})}, api
                ),
                ensure_ascii=False,
            ),
            file=sys.stderr,
        )
        raise SystemExit(1) from None
    except (RuntimeError, OSError, ValueError) as exc:
        print(
            json.dumps(
                notice_output({"error": {"code": "litepage_error", "message": str(exc)}}, api),
                ensure_ascii=False,
            ),
            file=sys.stderr,
        )
        raise SystemExit(1) from None
    finally:
        if api:
            api.close()


if __name__ == "__main__":
    main()
