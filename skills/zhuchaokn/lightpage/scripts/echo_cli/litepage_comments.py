"""Read and reply to comments on works owned by the current LightPage identity."""

import sys
import uuid

from echo_cli.compat import subparsers

ITEMS = "/v1/hosting/comments/manage/items"


def commands(root):
    comments = root.add_parser("comments", help="Read and reply to comments on your works")
    actions = subparsers(comments, dest="comment_command")
    listing = actions.add_parser("list", help="List comment summaries for one work")
    listing.add_argument("url")
    read = actions.add_parser("read", help="Read a comment or one page of its replies")
    read.add_argument("id", type=uuid.UUID)
    read.add_argument("--replies", action="store_true")
    for action in (listing, read):
        action.add_argument("--limit", type=int, choices=range(1, 21), default=10, metavar="1-20")
        action.add_argument("--cursor")
    reply = actions.add_parser("reply", help="Post a reply visible on the work page")
    reply.add_argument("id", type=uuid.UUID)
    reply.add_argument("--text", required=True)
    reply.add_argument("--operation-id", type=uuid.UUID)


def execute(api, args):
    if args.comment_command == "list":
        return api.request(
            "GET",
            ITEMS,
            authenticated=True,
            params={"url": args.url, "limit": args.limit, "cursor": args.cursor},
        )
    path = ITEMS + "/" + str(args.id)
    if args.comment_command == "read":
        if args.replies:
            return api.request(
                "GET",
                path + "/replies",
                authenticated=True,
                params={"limit": args.limit, "cursor": args.cursor},
            )
        if args.cursor:
            raise RuntimeError("Use --replies to page through replies")
        return api.request("GET", path, authenticated=True)
    operation = args.operation_id or uuid.uuid4()
    print("operation_id=" + str(operation), file=sys.stderr)
    return api.request(
        "POST",
        path + "/replies",
        authenticated=True,
        json={"text": args.text},
        headers={"Idempotency-Key": str(operation)},
    )
