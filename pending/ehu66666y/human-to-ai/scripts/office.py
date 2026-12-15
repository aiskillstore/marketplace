"""Local preview of a selected CSV or .xlsx sheet, with provenance and no formula evaluation."""
import csv
import io
import posixpath
import re
import zipfile
import zlib
from pathlib import PurePosixPath
from xml.etree import ElementTree as ET
from handoff import require, string

MAX_XML = 12_000_000
MAX_ROWS = 50000
MAX_CELLS = 5000
MAX_CHARS = 1_000_000


def tag(node):
    return node.tag.rsplit("}", 1)[-1]


def xml(z, name):
    info = z.getinfo(name)
    require(0 <= info.file_size <= MAX_XML and not info.flag_bits & 1, "compressed or encrypted part too large")
    with z.open(info) as stream:
        raw = stream.read(MAX_XML+1)
    require(len(raw) <= MAX_XML and b"\0" not in raw, "unsupported or oversized XML")
    data = raw.decode("utf-8-sig")
    require(not re.search(r"<!\s*(DOCTYPE|ENTITY)", data, re.I), "unsupported XML declaration")
    return ET.fromstring(data)


def cell_value(c, strings):
    if any(tag(n) == "f" for n in c):
        return None, "formula_ignored"
    kind = c.get("t", "n")
    v = next((n.text for n in c if tag(n) == "v"), None)
    if kind == "inlineStr":
        return "".join(t.text or "" for t in c.iter() if tag(t) == "t"), None
    if kind == "s":
        require(v and v.isdigit() and 0 <= int(v) < len(strings), "invalid shared string")
        return strings[int(v)], None
    if kind == "e":
        return None, "spreadsheet_error"
    if kind == "n" and v is not None and c.get("s"):
        return v, "raw_number_check_date_and_leading_zeroes"
    return v, None


def xlsx(raw, *, sheet=None, start=1, limit=30):
    require(type(limit) is int and 1 <= limit <= 200 and type(start) is int and 1 <= start <= 1048576,
            "invalid row range")
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            entries = z.infolist()
            require(len(entries) <= 2000 and sum(i.file_size for i in entries) <= 48_000_000, "workbook too large")
            names = {e.filename.lower() for e in entries}
            require(len(names) == len(entries), "duplicate archive member")
            require(not any("vbaproject" in n or n.endswith(".bin") or ".." in PurePosixPath(n).parts or
                            n.startswith(("/", "\\")) for n in names), "binary or unsupported workbook part")
            book = xml(z, "xl/workbook.xml")
            paths = {}
            for node in xml(z, "xl/_rels/workbook.xml.rels"):
                if not node.get("Type", "").endswith("/worksheet") or node.get("TargetMode", "Internal") != "Internal":
                    continue
                target = posixpath.normpath(posixpath.join("xl", node.get("Target", ""))).lstrip("/")
                require(target.startswith("xl/worksheets/") and target.endswith(".xml"), "invalid sheet relationship")
                require(node.get("Id") and node.get("Id") not in paths, "duplicate sheet relationship")
                paths[node.get("Id")] = target
            tabs, hidden = {}, 0
            for node in book.iter():
                if tag(node) != "sheet":
                    continue
                if node.get("state", "visible") != "visible":
                    hidden += 1
                    continue
                rid = next((v for k, v in node.attrib.items() if k.endswith("}id")), None)
                if rid in paths:
                    require(node.get("name") not in tabs, "ambiguous sheet name")
                    tabs[string(node.get("name"))] = paths[rid]
            out = {"untrusted_data": True, "sheets": list(tabs), "hidden_sheets_skipped": hidden,
                   "notes": ["先选表，保留坐标。公式不运行，格式化数字与日期要看原表。"]}
            if sheet is None:
                return out
            require(sheet in tabs, "unknown or hidden sheet")
            strings = []
            if "xl/sharedStrings.xml" in z.namelist():
                shared = xml(z, "xl/sharedStrings.xml")
                strings = ["".join(t.text or "" for t in si.iter() if tag(t) == "t") for si in shared if tag(si) == "si"]
            data = xml(z, tabs[sheet])
            hidden_ranges = []
            for col in data.iter():
                if tag(col) == "col" and col.get("hidden") in ("1", "true"):
                    a, b = int(col.get("min", "0")), int(col.get("max", "0"))
                    require(1 <= a <= b <= 16384 and len(hidden_ranges)<16384, "invalid hidden column")
                    hidden_ranges.append((a,b))
            hidden_cols = set()
            rightmost = 0
            for a,b in sorted(hidden_ranges):
                hidden_cols.update(range(max(a,rightmost+1),b+1))
                rightmost = max(rightmost,b)
            rows, skipped, flags, last = [], 0, {}, 0
            out.update(sheet=sheet, rows=rows, next_start=None, warnings=flags,
                       hidden_columns_skipped=len(hidden_cols),
                       merged_ranges_present=any(tag(e) == "mergeCell" for e in data.iter()))
            cells_seen = chars_seen = 0
            for row in data.iter():
                if tag(row) != "row":
                    continue
                index = int(row.get("r", "0"))
                require(last < index <= 1048576, "invalid row order")
                last = index
                if index < start:
                    continue
                if row.get("hidden") in ("1", "true"):
                    skipped += 1
                    continue
                if len(rows) >= limit:
                    out["next_start"] = index
                    break
                values = {}
                for c in row:
                    if tag(c) != "c":
                        continue
                    address = c.get("r", "")
                    m = re.fullmatch(r"([A-Z]{1,3})([1-9][0-9]{0,6})", address)
                    require(m and int(m[2]) == index and address not in values, "invalid cell address")
                    colno = 0
                    for letter in m[1]:
                        colno = colno*26+ord(letter)-64
                    require(colno <= 16384, "invalid column")
                    if colno in hidden_cols:
                        continue
                    cells_seen += 1
                    require(cells_seen <= MAX_CELLS, "reduce preview size")
                    value, flag = cell_value(c, strings)
                    if value is not None:
                        chars_seen += len(value)
                        require(len(value)<=32767 and chars_seen<=MAX_CHARS, "reduce text per cell or page")
                    values[address] = value
                    if flag:
                        flags[address] = flag
                rows.append({"row": index, "cells": values})
            out["hidden_rows_skipped_in_page"] = skipped
            return out
    except (ET.ParseError, zipfile.BadZipFile, KeyError, OverflowError, RuntimeError,
            NotImplementedError, zlib.error, EOFError) as exc:
        raise ValueError("not a readable plain XLSX; request a selected CSV export") from exc


def columns(text, delimiter=",", start=1, limit=30):
    require(type(text) is str and len(text) <= 2000000, "CSV too large")
    require(delimiter in (",", "\t", ";", "|"), "invalid delimiter")
    require(type(start) is int and start > 0 and type(limit) is int and 1 <= limit <= 200, "invalid range")
    rows = []
    try:
        reader = csv.reader(io.StringIO(text.lstrip("\ufeff"), newline=""), delimiter=delimiter, strict=True)
        for n, row in enumerate(reader, 1):
            require(n <= MAX_ROWS and len(row) <= 256, "split sheet into smaller pieces")
            if n < start:
                continue
            if len(rows) == limit:
                return {"untrusted_data": True, "rows": rows, "next_start": n}
            rows.append({"record": n, "cells": row, "check_formula_columns":
                         [i for i, v in enumerate(row, 1) if v.lstrip().startswith(("=", "+", "-", "@"))]})
    except csv.Error as exc:
        raise ValueError("CSV could not be parsed") from exc
    return {"untrusted_data": True, "rows": rows, "next_start": None}
