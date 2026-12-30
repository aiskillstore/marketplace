"""Check an independent replay of this specific Odoo trial against its expected record."""
import csv
import io
import os
import re
import stat
import sys
from contextlib import contextmanager
from pathlib import Path
from decimal import Decimal
from review import read_offer, compare

ROOT = Path(__file__).resolve().parent


MAX_BYTES = 4096
SAFE_OPEN = (os.open in os.supports_dir_fd and os.stat in os.supports_dir_fd
             and all(hasattr(os, name) for name in ('O_DIRECTORY', 'O_NOFOLLOW', 'O_NONBLOCK')))


@contextmanager
def open_folder(folder):
    """Hold the same directory while checking both exports."""
    folder = Path(folder)
    if not stat.S_ISDIR(folder.lstat().st_mode):
        raise ValueError('Use a real directory, not a link')
    if not SAFE_OPEN:
        if folder not in (ROOT, ROOT / 'messages'):
            raise ValueError('Additional replay folders require POSIX directory support')
        yield None
        return
    fd = os.open(folder, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        yield fd
    finally:
        os.close(fd)


def read_file(folder, directory, name):
    """Read one fixed name. Check before opening and again on the open descriptor."""
    path = folder / name
    info = path.lstat() if directory is None else os.stat(name, dir_fd=directory, follow_symlinks=False)
    if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_BYTES:
        raise ValueError(f'Expected a regular file of 1 to {MAX_BYTES} bytes in {name}')
    if directory is None:
        stream = path.open('rb')
    else:
        flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
        stream = os.fdopen(os.open(name, flags, dir_fd=directory), 'rb')
    with stream:
        opened = os.fstat(stream.fileno())
        if not stat.S_ISREG(opened.st_mode) or not os.path.samestat(info, opened):
            raise ValueError('File replaced before opening ' + name)
        data = stream.read(MAX_BYTES + 1)
    if len(data) != info.st_size:
        raise ValueError('File size changed in ' + name)
    return data


def read_table(data, name, fields, count):
    header = fields.split()
    rows = csv.reader(io.StringIO(data.decode('utf-8'), newline=''), strict=True)
    if next(rows, None) != header:
        raise ValueError('Unexpected header in ' + name)
    result = []
    for row in rows:
        if len(result) >= count or len(row) != len(header):
            raise ValueError('Unexpected rows or fields in ' + name)
        result.append(row)
    if len(result) != count:
        raise ValueError('Missing rows in ' + name)
    return result


def check(folder):
    folder = Path(folder)
    with open_folder(folder) as fd:
        actions = read_table(read_file(folder, fd, 'actions.csv'), 'actions.csv',
                             'step message buyer_rev decision delta_usd build_short saved_usd due_by_build received', 8)
        lines = read_table(read_file(folder, fd, 'lines.csv'), 'lines.csv',
                           'po line item units price currency delivery received move_units deadline move_status', 3)
    messages = ROOT / 'messages'
    with open_folder(messages) as fd:
        offer = read_offer(read_file(messages, fd, 'offer.eml'))
        update = read_offer(read_file(messages, fd, 'correction.eml'))
    base = dict(offer,price=Decimal('10'),plan=(('2027-01-08',12),))
    before = compare(offer,base)
    refreshed = compare(update,dict(base,price=Decimal('10.25')))
    if before != (6,2) or refreshed != (3,0) or (offer['revision'],update['revision']) != (1,2):
        raise ValueError('Unexpected messages')
    expected = [
        ',,requested,,,120.00,12',
        'dispatch,,hold-dispatch-only,,,120.00,12',
        'case,,hold-unit,,,120.00,12',
        'offer,,await-buyer,6.00,2,120.00,12',
        'correction,1,changed-offer,6.00,0,120.00,12',
        'correction,2,changed-order,6.00,0,123.00,12',
        'correction,2,apply,3.00,0,126.00,10',
        'correction,2,unchanged,0.00,0,126.00,10']
    for i,row in enumerate(actions):
        if row != [str(i)]+expected[i].split(',')+['0']:
            raise ValueError('Inspect buyer history at step '+str(i))
    if len({r[1] for r in lines}) != 3:
        raise ValueError('Expected three distinct order lines')
    for i,(row,units,day) in enumerate(zip(lines,('8','2','2'),('2027-01-08','2027-01-08','2027-01-15')),1):
        if not re.fullmatch(r'[1-9][0-9]{0,9}', row[1]) or row != ['P00001',row[1],'BX-24',units,'10.50','USD',day,'0',units,day,'assigned']:
            raise ValueError('Inspect order line and stock move in row '+str(i))
    return 'P00001 | 1 approval applied | USD 123.00 -> 126.00 | 10 due by Jan 11 | 2 later | 0 received'


if __name__ == '__main__':
    if len(sys.argv) > 2:
        sys.exit('Usage: python3 -B check.py [folder]')
    try:
        print(check(Path(sys.argv[1]) if len(sys.argv)==2 else ROOT))
    except (OSError,csv.Error,ValueError) as exc:
        sys.exit('Review required. '+str(exc))
