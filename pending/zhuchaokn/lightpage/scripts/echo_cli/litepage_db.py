"""Creator database inventory and operations."""

import json
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit

from echo_cli.compat import subparsers
from echo_cli.qr import create_qr


def commands(root):
    group = root.add_parser("db", help="Manage assigned LightPage databases")
    actions = subparsers(group, dest="db_command")
    listing = actions.add_parser("list", help="List assigned databases")
    listing.add_argument("--cursor", type=uuid.UUID)
    apply = actions.add_parser("apply", help="Apply for a new LightPage database")
    apply.add_argument(
        "--period", choices=("monthly", "annual"), help="Paid plan, monthly by default"
    )
    status = actions.add_parser("status", help="Check a database or paid application")
    target = status.add_mutually_exclusive_group()
    target.add_argument("--db", type=uuid.UUID)
    target.add_argument("--application", type=uuid.UUID, help="Application ID returned by db apply")
    destroy = actions.add_parser(
        "destroy", help="Request WeChat confirmation for a database return"
    )
    destroy.add_argument("--db", type=uuid.UUID, required=True)
    destroy.add_argument("--status", action="store_true", help="Only read return progress")
    executing = actions.add_parser("execute", help="Execute SQL once as the database owner")
    executing.add_argument("--db", type=uuid.UUID)
    executing.add_argument("--file", type=Path, required=True)
    operations = actions.add_parser("operation", help="Manage reusable work data operations")
    operation = subparsers(operations, dest="operation_command").add_parser(
        "apply", help="Register a data operation"
    )
    operation.add_argument("name")
    operation.add_argument("--db", type=uuid.UUID)
    operation.add_argument("--file", type=Path, required=True)
    bind = actions.add_parser("bind-work", help="Grant registered operations to a work")
    bind.add_argument("site_id", type=uuid.UUID)
    bind.add_argument("--db", type=uuid.UUID, required=True)
    bind.add_argument("--operation", action="append", required=True, help="Repeat per operation")
    actions.add_parser("work-binding", help="Read a work's database grant").add_argument(
        "site_id", type=uuid.UUID
    )
    actions.add_parser("unbind-work", help="Remove a work's database grant").add_argument(
        "site_id", type=uuid.UUID
    )
    schema = actions.add_parser("schema", help="Manage database tables")
    schema_actions = subparsers(schema, dest="schema_command")
    create = schema_actions.add_parser("apply", help="Create a managed database table")
    create.add_argument("name")
    create.add_argument("--db", type=uuid.UUID)
    create.add_argument("--file", type=Path, required=True)


def execute(api, args):
    root = "/v1/hosting/db"

    def list_databases(cursor=None, limit=20):
        params = {"limit": limit}
        if cursor:
            params["cursor"] = str(cursor)
        return api.request(
            "GET", root + "/databases", params=params, authenticated=True, response_limit=16384
        )

    if args.db_command == "list":
        return list_databases(args.cursor)
    if args.db_command == "apply":
        page = list_databases(limit=1)
        if page.get("new_checkout"):
            return apply_with_payment(api, root, page, args.period)
        if args.period:
            raise ValueError("Paid database applications are unavailable")
        return api.request("POST", root + "/applications", authenticated=True, response_limit=8192)
    if args.db_command == "status" and args.application:
        result = api.request(
            "GET",
            root + "/orders/" + str(args.application),
            authenticated=True,
            response_limit=8192,
        )
        result["application_id"] = result.pop("id")
        return result
    if args.db_command == "destroy":
        result = api.request(
            "GET" if args.status else "POST",
            "{}/databases/{}/return".format(root, args.db),
            authenticated=True,
            response_limit=8192,
        )
        url = result.pop("confirmation_url", None)
        if url:
            parsed = urlsplit(url)
            if (
                parsed.scheme != "https"
                or parsed.netloc != urlsplit(api.server).netloc
                or not re.fullmatch(r"/connect/[a-z0-9]{10}", parsed.path)
                or parsed.query
                or parsed.fragment
            ):
                raise ValueError("Invalid LightPage confirmation URL")
            result["qr_path"] = str(
                create_qr(url, prefix="database-return-", directory=api.store.path.parent)
            )
        return result
    if args.db_command in {"bind-work", "work-binding", "unbind-work"}:
        method = {"bind-work": "PUT", "work-binding": "GET", "unbind-work": "DELETE"}[
            args.db_command
        ]
        options = {}
        if method == "PUT":
            names = args.operation
            if (
                len(names) > 24
                or len(set(names)) != len(names)
                or any(not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", name) for name in names)
            ):
                raise ValueError("Provide up to 24 distinct registered operation names")
            options["json"] = {"database_id": str(args.db), "operations": names}
        return api.request(
            method,
            f"{root}/works/{args.site_id}/binding",
            authenticated=True,
            response_limit=8192,
            **options,
        )
    database_id = args.db
    if database_id is None:
        items = list_databases(limit=2)["items"]
        if len(items) != 1:
            raise ValueError("Specify --db using a database ID from lightpage db list")
        database_id = items[0]["id"]
    if args.db_command == "execute":
        with args.file.open("rb") as source:
            data = source.read(16385)
        if len(data) > 16384:
            raise ValueError("SQL must be at most 16 KiB")
        return api.request(
            "POST",
            "{}/databases/{}/execute".format(root, database_id),
            json={"sql": data.decode("utf-8")},
            authenticated=True,
            response_limit=131072,
        )
    if args.db_command in ("operation", "schema"):
        if not re.fullmatch(r"[a-z][a-z0-9_]{0,62}", args.name):
            raise ValueError("Use a lowercase name of at most 63 characters")
        with args.file.open("rb") as source:
            data = source.read(16385)
        if len(data) > 16384:
            raise ValueError("Operation definition must be at most 16 KiB")
        group = "operations" if args.db_command == "operation" else "schema/tables"
        return api.request(
            "PUT",
            "{}/databases/{}/{}/{}".format(root, database_id, group, args.name),
            json=json.loads(data.decode("utf-8")),
            authenticated=True,
            response_limit=16384,
        )
    if args.db_command == "status":
        return api.request(
            "GET",
            "{}/databases/{}".format(root, database_id),
            authenticated=True,
            response_limit=16384,
        )


def apply_with_payment(api, root, page, period):
    quote = page["new_checkout"]
    plans = {plan["period"]: plan["amount_fen"] for plan in quote["plans"]}
    pending = quote.get("order_id")
    if period is None:
        period = next(iter(plans)) if pending else "monthly"
    if period not in plans:
        raise ValueError("Complete the current database application before selecting another plan")
    application_id = str(uuid.UUID(pending)) if pending else str(uuid.uuid4())
    result = api.request(
        "POST",
        root + "/orders",
        authenticated=True,
        response_limit=8192,
        headers={"Idempotency-Key": application_id},
        json={"period": period, "amount_fen": plans[period], "purchase_key": application_id},
    )
    result["application_id"] = result.pop("id")
    code = result.pop("code_url", None)
    if result["state"] == "pending" and code:
        if not re.fullmatch(r"weixin://wxpay/[!-~]{1,240}", code):
            raise ValueError("Invalid WeChat Pay QR URL")
        result["qr_path"] = str(
            create_qr(code, prefix="database-payment-", directory=api.store.path.parent)
        )
    if "notice" in page:
        result.setdefault("notice", page["notice"])
    return result
