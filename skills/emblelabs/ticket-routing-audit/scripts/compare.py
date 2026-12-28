"""Compare routing proposals against a buyer's held-out answers. Python 3.10+.
Reads three local CSVs. Prints aggregate JSON only. No network or third-party packages.
"""
import argparse
import csv
import json
import re
import sys
from collections import Counter
from pathlib import Path

TOKEN = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}')
STATES = ('correct', 'wrong', 'review')


def read_file(path, field):
    if not path.is_file() or path.stat().st_size > 20_000_000:
        raise ValueError('Use a regular CSV file no larger than 20 MB.')
    with path.open(encoding='utf-8-sig', newline='') as f:
        reader = csv.reader(f, strict=True)
        if next(reader, None) != ['ticket_id',field]:
            raise ValueError(f'Expected exactly ticket_id,{field}.')
        items = {}
        for i, row in enumerate(reader, 2):
            if len(row) != 2 or not all(TOKEN.fullmatch(x) for x in row):
                raise ValueError(f'Invalid ID or queue code in record {i}.')
            ticket, decision = row
            if ticket in items:
                raise ValueError(f'Duplicate ticket in record {i}.')
            if decision == 'REVIEW' and field == 'expected':
                raise ValueError('REVIEW cannot be a reference destination.')
            items[ticket] = decision
    if not items:
        raise ValueError('The file has no records.')
    return items


def score(key, before, after, max_review, max_errors):
    if not key or key.keys() != before.keys() or key.keys() != after.keys():
        raise ValueError('The three files must contain exactly the same ticket IDs.')
    if min(max_review,max_errors) < 0:
        raise ValueError('Use nonnegative limits.')

    def classify(expected, actual):
        if actual == 'REVIEW':
            return 'review'
        return 'correct' if actual == expected else 'wrong'

    pairs = Counter((classify(v,before[k]),classify(v,after[k])) for k,v in key.items())
    matrix = {i:{j:pairs[i,j] for j in STATES} for i in STATES}
    result = {'tickets':len(key),'transitions':matrix,
              'limits':{'max_review':max_review,'max_errors':max_errors}}
    for j, name in enumerate(('baseline','candidate')):
        counts = {s:sum(n for pair,n in pairs.items() if pair[j] == s) for s in STATES}
        counts['within_limits'] = counts['review'] <= max_review and counts['wrong'] <= max_errors
        result[name] = counts
    return result


def limit(value):
    if not re.fullmatch('[0-9]{1,10}',value):
        raise argparse.ArgumentTypeError('Enter a nonnegative whole number.')
    return int(value)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for arg in ('key','baseline','candidate'):
        p.add_argument(arg,type=Path)
    p.add_argument('--max-review',required=True,type=limit)
    p.add_argument('--max-errors',required=True,type=limit)
    args = p.parse_args()
    inputs = [('key',args.key,'expected'),('baseline',args.baseline,'decision'),
              ('candidate',args.candidate,'decision')]
    data = []
    for name,path,field in inputs:
        try:
            data.append(read_file(path, field))
        except (OSError, UnicodeError, csv.Error):
            sys.exit(f'{name}: cannot read a regular UTF-8 CSV.')
        except ValueError as exc:
            sys.exit(f'{name}: {exc}')
    try:
        result = score(*data, args.max_review, args.max_errors)
    except ValueError as exc:
        sys.exit(str(exc))
    print(json.dumps(result,indent=2))


if __name__ == '__main__':
    main()
