"""Price changes in a single currency. Read a local CSV and print JSON."""
import csv, json, re, sys
from fractions import Fraction as F

HEADER = ['item','old_units','old_price','new_units','new_price','monthly_units']

def number(value, money=False):
    pattern = r'[0-9]{1,7}(?:\.[0-9]{1,2})?' if money else r'[0-9]{1,8}'
    if not re.fullmatch(pattern, value) or F(value) <= 0:
        raise ValueError('Check positive quantities and case prices')
    return int(F(value)*100) if money else int(value)

def show(x, digits=2):
    k = 10**digits
    n = int(abs(x)*k + F(1,2))
    return ('-' if x < 0 and n else '') + str(n//k) + '.' + str(n%k).zfill(digits)

def audit(stream):
    rows = csv.reader(stream, strict=True)
    if next(rows,None) != HEADER:
        raise ValueError('Expected '+','.join(HEADER))
    seen, lines = set(), []
    for i, row in enumerate(rows,2):
        if len(row)!=6:
            raise ValueError(f'Check column count in record {i}')
        item, a, p, b, q, m = [v.strip() for v in row]
        if not item or item.casefold() in seen or len(item)>120 or not item.isprintable():
            raise ValueError(f'Check missing or duplicate item in record {i}')
        seen.add(item.casefold())
        a,b,p,q = number(a),number(b),number(p,True),number(q,True)
        old,new = F(p,a*100),F(q,b*100)
        line = dict(item=item,record=i,old_unit=show(old,10),new_unit=show(new,10),
                    case_pct=show((F(q,p)-1)*100),unit_pct=show((new/old-1)*100),
                    direction='up' if new>old else 'down' if new<old else 'flat',
                    parity_max=show(F(p*b//a,100)),monthly_change=None)
        delta = billed = None
        if m:
            m = number(m)
            ca,cb = (m+a-1)//a,(m+b-1)//b
            delta,billed = m*(new-old),F(cb*q-ca*p,100)
            line.update(monthly_change=show(delta),annual_change=show(delta*12),
                        old_cases=ca,new_cases=cb,old_extra=ca*a-m,new_extra=cb*b-m,
                        whole_case_change=show(billed))
        lines.append((delta,billed,line))
    if not lines:
        raise ValueError('No items')
    priced = [(x,y) for x,y,_ in lines if x is not None]
    lines.sort(key=lambda t:(t[0] is not None,t[0] or 0),reverse=True)
    result = dict(items=[r for _,_,r in lines],lines_with_volume=len(priced))
    if priced:
        total=sum(x for x,_ in priced)
        result.update(monthly_change=show(total),annual_change=show(total*12),
                      whole_case_monthly_change=show(sum(y for _,y in priced)))
    return result

if __name__ == '__main__':
    if len(sys.argv)!=2:
        sys.exit('Usage: python3 check.py input.csv')
    try:
        with open(sys.argv[1],encoding='utf-8-sig',newline='') as source:
            print(json.dumps(audit(source),indent=2,ensure_ascii=False))
    except (ValueError,csv.Error,OSError) as exc:
        sys.exit(str(exc))
