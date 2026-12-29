"""Check an independent replay of this specific Odoo trial against its expected record."""
import csv
import sys
from pathlib import Path
from decimal import Decimal
from review import read_offer, compare

ROOT = Path(__file__).resolve().parent


def check(folder):
    def read(name, fields):
        with (folder / name).open(newline='',encoding='utf-8') as f:
            rows = list(csv.reader(f, strict=True))
        if not rows or rows[0] != fields.split() or any(len(row)!=len(rows[0]) for row in rows):
            raise ValueError('Unexpected fields in '+name)
        return rows[1:]

    actions = read('actions.csv','step message buyer_rev decision delta_usd build_short saved_usd due_by_build received')
    lines = read('lines.csv','po line item units price currency delivery received move_units deadline move_status')
    offer = read_offer((ROOT/'messages/offer.eml').read_bytes())
    update = read_offer((ROOT/'messages/correction.eml').read_bytes())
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
    if len(actions) != len(expected):
        raise ValueError('Missing or additional step')
    for i,row in enumerate(actions):
        if row != [str(i)]+expected[i].split(',')+['0']:
            raise ValueError('Inspect buyer history at step '+str(i))
    if len(lines) != 3 or len({r[1] for r in lines}) != 3:
        raise ValueError('Expected three distinct order lines')
    for i,(row,units,day) in enumerate(zip(lines,('8','2','2'),('2027-01-08','2027-01-08','2027-01-15')),1):
        if not row[1].isdigit() or row != ['P00001',row[1],'BX-24',units,'10.50','USD',day,'0',units,day,'assigned']:
            raise ValueError('Inspect order line and stock move in row '+str(i))
    return 'P00001 | 1 approval applied | USD 123.00 -> 126.00 | 10 due by Jan 11 | 2 later | 0 received'


if __name__ == '__main__':
    if len(sys.argv) > 2:
        sys.exit('Usage: python3 -B check.py [folder]')
    try:
        print(check(Path(sys.argv[1]) if len(sys.argv)==2 else ROOT))
    except (OSError,csv.Error,ValueError) as exc:
        sys.exit('Review required. '+str(exc))
