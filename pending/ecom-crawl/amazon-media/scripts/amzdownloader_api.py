#!/usr/bin/env python3
"""Bounded AmzDownloader REST fallback. API key is read from the environment."""
import argparse
import json
import sys
import uuid
from client import Client, job_path, media_path

def parser():
    value = argparse.ArgumentParser(description="Use AmzDownloader without exposing API keys in arguments")
    sub = value.add_subparsers(dest="command", required=True)
    sub.add_parser("usage")
    for name in ("create", "extract", "convert"):
        command = sub.add_parser(name)
        command.add_argument("--url", required=True)
        command.add_argument("--idempotency-key")
        if name == "extract":
            command.add_argument("--max-polls", type=int, default=20)
        if name == "convert":
            command.add_argument("--country")
    for name in ("status", "result"):
        command = sub.add_parser(name)
        command.add_argument("--job-id", required=True)
    media = sub.add_parser("media")
    media.add_argument("--asin", required=True)
    media.add_argument("--marketplace", default="amazon.com")
    media.add_argument("--idempotency-key")
    return value

def execute(args, client):
    if args.command == "usage":
        return client.request("GET", "/usage")[1]
    if args.command == "extract":
        return client.extract(args.url, args.idempotency_key, max_polls=args.max_polls)
    if args.command in ("create", "convert"):
        body = {"url": args.url}
        if args.command == "convert" and args.country:
            body["country"] = args.country
        return client.request("POST", "/scrapes" if args.command == "create" else "/videos/convert", body, args.idempotency_key or str(uuid.uuid4()))[1]
    if args.command in ("status", "result"):
        return client.request("GET", job_path(args.job_id, "/result" if args.command == "result" else ""))[1]
    if args.command == "media":
        return client.request("GET", media_path(args.asin, args.marketplace), idempotency_key=args.idempotency_key or str(uuid.uuid4()))[1]
    raise ValueError("Unsupported command")

if __name__ == "__main__":
    args = parser().parse_args()
    try:
        print(json.dumps(execute(args, Client()), indent=2))
    except Exception as error:
        sys.exit(str(error))
