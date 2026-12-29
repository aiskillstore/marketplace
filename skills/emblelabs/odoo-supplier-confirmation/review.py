"""Review the lab's exact, fictional, structured supplier email format. No I/O."""
from email import policy
from email.parser import BytesParser
from datetime import date
from decimal import Decimal
import re

PATTERN = (r'PO (P[0-9]{5}) / revision ([1-9][0-9]?)\n'
           r'Item ([A-Z0-9-]+) / unit ([A-Z]+) / ([A-Z]{3}) ([0-9]{1,6}\.[0-9]{2}) each\n'
           r'(Delivery|Dispatch) ([0-9]{4}-[0-9]{2}-[0-9]{2}) x ([1-9][0-9]{0,3})\n'
           r'(Delivery|Dispatch) ([0-9]{4}-[0-9]{2}-[0-9]{2}) x ([1-9][0-9]{0,3})\n?')


def read_offer(data):
    """A mailbox, PDF reader and identity verification are deliberately out of scope."""
    if not 0 < len(data) < 4096:
        raise ValueError('format')
    mail = BytesParser(policy=policy.strict).parsebytes(data)
    if mail.is_multipart() or mail.get_content_type() != 'text/plain':
        raise ValueError('format')
    if mail.get_all('From') != ['orders@example.invalid']:
        raise ValueError('source')
    parts = re.fullmatch(PATTERN, mail.get_content().replace('\r\n', '\n'))
    if not parts:
        raise ValueError('format')
    po, rev, sku, uom, currency, price, first, day, early, second, later, rest = parts.groups()
    if first != 'Delivery' or second != 'Delivery':
        raise ValueError('dispatch-only')
    if date.fromisoformat(day) >= date.fromisoformat(later):
        raise ValueError('date-order')
    if Decimal(price) <= 0:
        raise ValueError('price')
    return dict(po=po, revision=int(rev), item=sku, unit=uom, currency=currency,
                price=Decimal(price), plan=((day, int(early)), (later, int(rest))))


def compare(offer, baseline, need_day='2027-01-11', demand=10):
    for key in ('po', 'item', 'unit', 'currency'):
        if offer[key] != baseline[key]:
            raise ValueError(key)
    total = sum(n for _, n in offer['plan'])
    if total != sum(n for _, n in baseline['plan']):
        raise ValueError('quantity')
    covered = sum(n for day, n in offer['plan'] if day <= need_day)
    return (offer['price'] - baseline['price']) * total, max(0, demand - covered)


def decide(original, latest, buyer_revision, snapshot, current):
    """An approval refers to the exact proposal and PO the buyer saw."""
    if not buyer_revision:
        return 'await-buyer'
    if latest != original or buyer_revision != latest['revision']:
        return 'changed-offer'
    if current != snapshot:
        return 'changed-order'
    return 'apply'
