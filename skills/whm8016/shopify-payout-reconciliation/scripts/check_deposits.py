#!/usr/bin/env python3
"""Reconcile Shopify payout summaries with posted bank CSVs. Python 3.9+."""

import argparse
import csv
import io
import json
import re
import stat
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import NamedTuple

LIMIT = 500
MAX_BYTES = 2_000_000
PAYOUT = ("Bank Reference", "Total", "Currency", "Status")
BANK = ("Bank Reference", "Amount", "Currency")
REPORT = ("result", "payout_record", "bank_record", "currency", "bank_minus_payout")
# The demo deliberately cancels two differences, then swaps a reference.
DEMO = (
    "Payout Date,Status,Total,Currency,Bank Reference\n"
    "2026-12-18,Deposited,181.60,USD,BR-71\n"
    "2026-12-18,Deposited,100.00,USD,BR-72\n"
    "2026-12-18,Deposited,100.00,USD,BR-73\n"
    "2026-12-21,Deposited,34.00,USD,00076\n"
    "2026-12-22,Scheduled,55.00,USD,BR-77\n",
    "Bank Reference,Amount,Currency\n"
    "BR-73,99.97,USD\n"
    "BR-71,181.63,USD\n"
    "BR-75,100.00,USD\n"
    "00076,34.00,USD\n",
)


class Invalid(Exception):
    """Only messages built from fixed strings and record numbers leave this process."""


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Invalid("Check the arguments with --help.")


class Entry(NamedTuple):
    number: int
    ref: str
    cents: int
    currency: str
    eligible: bool


def load_csv(path, side):
    try:
        if not stat.S_ISREG(path.stat().st_mode):
            raise Invalid(side + " input must be a regular file.")
        with path.open("rb") as stream:
            raw = stream.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise Invalid(side + " input exceeds 2 MB.")
        return raw.decode("utf-8-sig")
    except (OSError, ValueError):
        raise Invalid("Check the " + side + " file path and UTF-8 encoding.") from None


def money(value, where):
    if not re.fullmatch(r"[+-]?[0-9]{1,12}(?:\.[0-9]{1,2})?", value):
        raise Invalid(where + "expected a plain signed amount with up to two decimals.")
    whole, _, fraction = value.lstrip("+-").partition(".")
    cents = int(whole) * 100 + int(fraction.ljust(2, "0"))
    return -cents if value.startswith("-") else cents


def decimal(cents):
    return ("-" if cents < 0 else "") + f"{abs(cents) // 100}.{abs(cents) % 100:02d}"


def parse(text, side, columns):
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    head = [s.strip() for s in next(reader, [])]
    if not head or len(head) > 120 or len(set(head)) != len(head) or "" in head:
        raise Invalid(side + " needs 1 to 120 distinct nonempty column names.")
    if len(set(columns)) != len(columns) or not set(columns) <= set(head):
        raise Invalid("Check the " + side + " headers and column mapping.")
    positions = [head.index(k) for k in columns]
    entities = [head.index(k) for k in ("Business Entity ID", "Business Entity Name")
                if k in head and side == "payout"]
    bank_status = [i for i, s in enumerate(head)
                   if side == "bank" and s.casefold() in {"status", "posting status", "transaction status"}]
    scope, rows = set(), []
    for number, fields in enumerate(reader, 2):
        if number > LIMIT + 1:
            raise Invalid(side + " exceeds the 500 record limit.")
        where = f"{side} record {number}: "
        if len(fields) != len(head):
            raise Invalid(where + "wrong number of fields.")
        if any(fields[i].strip().lower() not in {"posted", "booked", "settled", "completed", "cleared"}
               for i in bank_status):
            raise Invalid(where + "confirm and use posted bank entries only.")
        scope.add(tuple(fields[i].strip() for i in entities))
        if len(scope) > 1:
            raise Invalid("Use one Shopify business entity per comparison.")
        ref, value, cc, *status = (fields[i].strip() for i in positions)
        if ref.lower() in {"-", "--", "n/a", "n.a.", "none", "null", "not available"}:
            ref = ""
        if (len(ref) > 160 or any(unicodedata.category(c).startswith("C") for c in ref)
                or re.fullmatch(r"[+-]?[0-9]+(?:\.[0-9]*)?[eE][+-]?[0-9]+", ref)):
            raise Invalid(where + "check the reference in the original export.")
        if not re.fullmatch("[A-Za-z]{3}", cc):
            raise Invalid(where + "use a three-letter currency code.")
        eligible = not status or status[0].lower() in {"paid", "deposited"}
        rows.append(Entry(number, ref, money(value, where), cc.upper(), eligible))
    if not rows:
        raise Invalid(side + " has no records.")
    return rows


def reconcile(payouts, bank):
    groups = defaultdict(lambda: ([], []))
    report = []

    def single(row, side, reason):
        report.append((reason, row.number if side == 0 else "",
                       row.number if side == 1 else "", "", ""))

    for side, records in enumerate((payouts, bank)):
        for row in records:
            if not row.ref:
                single(row, side, "missing_reference")
            else:
                groups[row.ref][side].append(row)

    for left, right in groups.values():
        if len(left) > 1 or len(right) > 1:
            for side, entries in enumerate((left, right)):
                for row in entries:
                    single(row, side, "ambiguous_reference")
        elif not left:
            single(right[0], 1, "bank_only")
        elif not left[0].eligible:
            single(left[0], 0, "status_review")
            if right:
                single(right[0], 1, "status_review")
        elif not right:
            single(left[0], 0, "payout_only")
        else:
            p, b = left[0], right[0]
            if p.currency != b.currency:
                report.append(("currency_diff", p.number, b.number, "", ""))
            else:
                gap = b.cents - p.cents
                report.append(("amount_diff" if gap else "agrees", p.number,
                               b.number, p.currency, decimal(gap)))
    return report


def compare_totals(payouts, bank):
    sides = [defaultdict(int), defaultdict(int)]
    for side, rows in enumerate((payouts, bank)):
        for row in rows:
            if row.eligible:
                sides[side][row.currency] += row.cents
    left, right = sides
    common = left.keys() & right.keys()
    return {"common_currencies": len(common),
            "equal_totals": sum(left[key] == right[key] for key in common),
            "one_sided_currencies": len(left.keys() ^ right.keys())}


def run():
    cli = Parser(description=__doc__, allow_abbrev=False)
    cli.add_argument("--demo", action="store_true", help="Use only the fictional example.")
    cli.add_argument("--payouts", type=Path, help="Shopify payout summary CSV.")
    cli.add_argument("--bank", type=Path, help="Posted bank deposits CSV.")
    cli.add_argument("--bank-reference", default=BANK[0], help="Bank reference column.")
    cli.add_argument("--bank-amount", default=BANK[1], help="Bank amount column.")
    cli.add_argument("--bank-currency", default=BANK[2], help="Bank currency column.")
    cli.add_argument("--review-csv", type=Path,
                     help="Write a new CSV with record numbers, currency and difference.")
    args = cli.parse_args()
    cols = (args.bank_reference, args.bank_amount, args.bank_currency)
    if args.demo:
        if args.payouts or args.bank or cols != BANK:
            raise Invalid("Use --demo without files or bank column mappings.")
        texts = DEMO
    elif args.payouts and args.bank:
        try:
            if args.payouts.samefile(args.bank):
                raise Invalid("Choose two distinct CSV files.")
        except (OSError, ValueError):
            raise Invalid("Check both file paths.") from None
        texts = (load_csv(args.payouts, "payout"), load_csv(args.bank, "bank"))
    else:
        raise Invalid("Specify --payouts and --bank, or use --demo.")

    payouts = parse(texts[0], "payout", PAYOUT)
    bank = parse(texts[1], "bank", cols)
    report = reconcile(payouts, bank)
    if args.review_csv:
        if args.review_csv.suffix.lower() != ".csv":
            raise Invalid("Choose a new .csv output name.")
        try:
            with args.review_csv.open("x", encoding="utf-8-sig", newline="") as stream:
                writer = csv.writer(stream)
                writer.writerow(REPORT)
                writer.writerows(report)
        except (OSError, ValueError):
            raise Invalid("Cannot write the output. Choose a new writable .csv path.") from None
    counts = Counter(row[0] for row in report)
    exceptions = [row for row in report if row[0] != "agrees"]
    return {
        "demo": args.demo, "payout_records": len(payouts), "bank_records": len(bank),
        "payouts_outside_status": sum(not row.eligible for row in payouts),
        "currency_checks": compare_totals(payouts, bank),
        "counts": dict(sorted(counts.items())), "review_items": len(exceptions),
        "first_review_items": [dict(zip(REPORT[:3], row[:3])) for row in exceptions[:12]],
        "review_csv_written": bool(args.review_csv),
    }


if __name__ == "__main__":
    try:
        print(json.dumps(run(), indent=2))
    except (Invalid, csv.Error) as exc:
        reason = str(exc) if isinstance(exc, Invalid) else "Check CSV quoting and field size."
        print(json.dumps({"error": reason}), file=sys.stderr)
        sys.exit(2)
