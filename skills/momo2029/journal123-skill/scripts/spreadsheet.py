#!/usr/bin/env python3
"""Append journal metadata to a new .xlsx; only send the specified column."""

import argparse
import os
import re
from pathlib import Path
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.cell.rich_text import CellRichText
from openpyxl.utils import column_index_from_string
from openpyxl.utils.exceptions import InvalidFileException

from journal123 import call_api


FIELDS = ('status', 'issn', 'name', 'publisher', 'country', 'oa', 'apcUsd',
          'apcStatus', 'hIndex', 'mean', 'output', 'homepage', 'url')


def query_for(cell):
    if cell.data_type in ('f', 'e'):
        return None
    value = cell.value
    if isinstance(value, int) and 10000000 <= value <= 99999999:
        return str(value)
    if isinstance(value, (str, CellRichText)):
        query = str(value).strip()
        if query and not query.startswith('=') and len(query.encode('utf-16-le')) <= 600:
            return query
    return None


def lookup(queries, lang):
    results = {}
    batch_size = 50 if os.getenv('JOURNAL123_TOKEN', '').strip() else 10
    for start in range(0, len(queries), batch_size):
        batch = queries[start:start + batch_size]
        items = call_api('get_journals', {'queries': batch, 'lang': lang}).get('items')
        if not isinstance(items, list) or len(items) != len(batch):
            raise RuntimeError('Incomplete journal response')
        for query, item in zip(batch, items):
            if (not isinstance(item, dict) or item.get('query') != query or
                    item.get('status') not in ('exact', 'ambiguous', 'unmatched', 'conflict')):
                raise RuntimeError('Unexpected journal response; no output written')
            results[query] = item
    return results


def enrich(source, output, column, sheet=None, lang='en'):
    source, output = Path(source), Path(output)
    if source.suffix.lower() != '.xlsx' or output.suffix.lower() != '.xlsx':
        raise ValueError('Input and output must be .xlsx files')
    if output.exists():
        raise ValueError('Choose a new output file; existing files are never overwritten')
    if not re.fullmatch('[A-Za-z]{1,3}', column):
        raise ValueError('Specify one Excel column letter, e.g. B')
    index = column_index_from_string(column.upper())
    book = load_workbook(source, rich_text=True)
    try:
        if sheet is not None and sheet not in book.sheetnames:
            raise ValueError('Worksheet not found')
        ws = book[sheet] if sheet is not None else book.active
        if ws not in book.worksheets or index > ws.max_column:
            raise ValueError('Select a worksheet and an existing journal column')
        offset = ws.max_column + 1
        if offset + len(FIELDS) - 1 > 16384:
            raise ValueError('Not enough free Excel columns')
        rows = [query_for(cell) for cell, in ws.iter_rows(min_row=2, min_col=index, max_col=index)]
        results = lookup(list(dict.fromkeys(q for q in rows if q)), lang)
        for col, field in enumerate(FIELDS, offset):
            ws.cell(1, col, 'journal123.' + field)
        for row, query in enumerate(rows, 2):
            item = results.get(query)
            status = item['status'] if item else 'unmatched'
            ws.cell(row, offset, status)
            if status != 'exact':
                continue
            for col, field in enumerate(FIELDS[1:], offset + 1):
                value = item.get(field)
                if value is None:
                    continue
                if not isinstance(value, (str, int, float)):
                    raise RuntimeError('Unexpected journal field type')
                cell = ws.cell(row, col, value)
                if isinstance(value, str):
                    # Even a leading '=' or Excel error literal must stay inert text.
                    cell.data_type = 's'
        with output.open('xb') as stream:
            try:
                book.save(stream)
            except (OSError, ValueError, TypeError):
                output.unlink()
                raise
    finally:
        book.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input')
    parser.add_argument('output')
    parser.add_argument('--column', required=True, help='Excel column letter for names or ISSNs (row 1 is the header)')
    parser.add_argument('--sheet', help='Worksheet name (default: active worksheet)')
    parser.add_argument('--lang', choices=('en', 'zh', 'es', 'pt'), default='en')
    args = parser.parse_args()
    try:
        enrich(args.input, args.output, args.column, args.sheet, args.lang)
    except (OSError, BadZipFile, InvalidFileException, RuntimeError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == '__main__':
    main()
