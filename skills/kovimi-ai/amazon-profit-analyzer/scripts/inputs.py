"""Read only explicit local inputs. Never evaluate workbook expressions."""
import csv,hashlib,io,json,re,zipfile
from pathlib import Path
from xml.etree import ElementTree as ET
from engine import D, Problem,check,whitelist,FIELDS,RATES,IDENT,label

MAX=20*1024**2
COLS=FIELDS|{"currency","price_step"}
ALIASES={k:k for k in COLS}
for key,names in dict(sku="seller sku|msku|商品编码",price="selling price|unit price|售价",
    units="units sold|销量",product="sourcing cost|采购单价",freight="inbound freight|单件头程",
    fulfillment="fba fee|fbm fulfillment",referral_rate="referral fee %|佣金率",
    ad_value="ad cost per unit|ad spend|tacos").items():
    ALIASES.update(dict.fromkeys(names.split("|"),key))

def data(path):
    path=Path(path)
    check(path.is_file() and not path.is_symlink(),"input","UNSAFE_FILE","Select a regular local file",4)
    with path.open("rb") as f:
        b=f.read(MAX+1)
    check(len(b)<=MAX,"input","UNSAFE_FILE","Limit input to 20 MiB",4)
    return b

def digest(b):
    return hashlib.sha256(b).hexdigest()

def parse(b):
    def pairs(seq):
        obj={}
        for k,v in seq:
            check(k not in obj,k,"DUPLICATE_KEY")
            obj[k]=v
        return obj
    def invalid(_):
        raise Problem("number","INVALID_DECIMAL")
    return json.loads(b.decode("utf-8-sig"),object_pairs_hook=pairs,parse_constant=invalid,parse_float=invalid)

def excel():
    try:
        import openpyxl
        return openpyxl
    except ImportError:
        raise Problem("xlsx","MISSING_DEPENDENCY","Install openpyxl or use CSV and JSON",5)

def safe_book(b):
    lib=excel()
    def safe(ok):
        check(ok,"xlsx","UNSAFE_FILE","Export a clean, local values-only XLSX or UTF-8 CSV",4)
    try:
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            files=z.infolist()
            safe(len(files)<=2000 and sum(i.file_size for i in files)<=150*1024**2)
            seen=set()
            for info in files:
                n=info.filename.lower()
                safe(n not in seen and not info.flag_bits&1 and not n.startswith("/") and
                     not any(s in n for s in ("..","\\",":","vbaproject","externallink","connections","embeddings/","activex","querytables","macrosheet",".bin")))
                seen.add(n)
                raw=z.read(info)
                if n.endswith((".rels",".xml")):
                    safe(b"\x00" not in raw and not re.search(br"<!DOCTYPE|<!ENTITY|macroenabled|vbaproject",raw,re.I))
                    if n.endswith(".rels"):
                        for rel in ET.fromstring(raw):
                            target=rel.get("Target","")
                            safe(rel.get("TargetMode","").lower()!="external" and ":" not in target and not target.startswith(("//","\\")))
                    if n.startswith("xl/worksheets/") and n.endswith(".xml"):
                        for _,el in ET.iterparse(io.BytesIO(raw)):
                            if el.tag.endswith("}row"):
                                safe(int(el.get("r","1"))<=10001)
                            if el.tag.endswith("}c"):
                                ref=el.get("r","A1")
                                col,row=lib.utils.cell.coordinate_from_string(ref)
                                safe(lib.utils.column_index_from_string(col)<=100 and row<=10001)
                            el.clear()
        return lib.load_workbook(io.BytesIO(b),keep_links=False)
    except Problem:
        raise
    except Exception:
        safe(False)

def table(path,b,sheet=None,header_row=1):
    ext=Path(path).suffix.lower()
    check(type(header_row) is int and 1<=header_row<=10000,"header_row")
    hidden,formula,pct,numeric=set(),set(),set(),set()
    if ext==".xlsx":
        w=safe_book(b)
        if sheet is None and len(w.sheetnames)==1:
            sheet=w.sheetnames[0]
        check(sheet in w.sheetnames,"sheet","CHOOSE_SHEET",", ".join(w.sheetnames),3)
        s=w[sheet]
        check(s.sheet_state=="visible" and not any(v.hidden for v in s.column_dimensions.values()),"sheet","HIDDEN_COLUMNS","Unhide relevant columns and sheet",3)
        hidden={i for i,t in s.row_dimensions.items() if t.hidden}
        rows=[]
        for cells in s.rows:
            row=[]
            for c in cells:
                pos=(c.row,c.column-1)
                v=c.value
                if c.data_type in ("f","e"):
                    formula.add(c.row)
                    v="[formula or error]"
                if type(v) in (float,int):
                    numeric.add(pos)
                    if "%" in c.number_format:
                        pct.add(pos)
                    if isinstance(v,int) and re.fullmatch("0{2,256}",c.number_format):
                        v=str(v).zfill(len(c.number_format))
                row.append("" if v is None else str(v).strip())
            rows.append(row)
        w.close()
    else:
        check(ext in (".csv",".tsv") and not b.startswith((b"PK",b"%PDF",b"MZ\x90",b"\xd0\xcf\x11\xe0")) and b"\0" not in b,"input","UNSAFE_FILE","Use UTF-8 CSV, TSV or XLSX",4)
        check(sheet in (None,"CSV"),"sheet")
        sheet="CSV"
        rows=[]
        for row in csv.reader(io.StringIO(b.decode("utf-8-sig"),newline=""),delimiter="\t" if ext==".tsv" else ",",strict=True):
            check(len(row)<=100 and len(rows)<10001,"input","UNSAFE_FILE","Maximum 100 columns and 10000 rows",4)
            rows.append([v.strip() for v in row])
    check(len(rows)>header_row and header_row not in hidden|formula,"header_row","EMPTY_OR_INVALID_HEADER")
    head=rows[header_row-1]
    check(head and all(head) and len({i.casefold() for i in head})==len(head),"headers","DUPLICATE_OR_EMPTY_HEADER","Rename duplicate or blank headers",3)
    for h in head:
        label(h,"header")
    suggested={h:ALIASES[h.casefold()] for h in head if h.casefold() in ALIASES}
    missing=sorted({"sku","currency","price","referral_rate","ad_mode"}-set(suggested.values()))
    if "fixed_total" not in suggested.values():
        missing+=sorted({"product","freight","fulfillment"}-set(suggested.values()))
    mapped={}
    kinds={}
    ambiguous=[]
    for j,h in enumerate(head):
        vals={( "excel_percent" if (i,j) in pct else "percent" if r[j].endswith("%") else
               "number" if re.fullmatch(r"[\d.]+",r[j]) else "text")
               for i,r in enumerate(rows[header_row:],header_row+1) if j<len(r) and r[j]}
        kinds[h]=sorted(vals)
        k=suggested.get(h)
        if k in RATES:
            mapped[h]="percent" if vals<= {"percent","excel_percent"} else "confirm"
        elif k=="ad_value":
            mapped[h]="by ad_mode"
        elif k:
            mapped[h]="identifier" if k in IDENT|{"currency","ad_mode"} else "count" if k=="units" else "amount"
        if h!=k or mapped.get(h)=="confirm" or (k=="ad_value" and "ad_mode" in head and any(
            len(r)>max(j,head.index("ad_mode")) and r[head.index("ad_mode")]=="rate" and r[j] and
            not r[j].endswith("%") and (i,j) not in pct for i,r in enumerate(rows[header_row:],header_row+1))):
            ambiguous.append(h)
    preview=dict(source_hash=digest(b),sheet=sheet,header_row=header_row,rows=len(rows)-header_row,
        columns=suggested,types=kinds,units=mapped,missing=missing,ambiguous=ambiguous,
        unmapped=[h for h in head if h not in suggested],hidden_rows=sorted(hidden),formula_rows=sorted(formula),
        total_candidates=[i for i,r in enumerate(rows[header_row:],header_row+1) if any(v.lower() in ("total","grand total","合计","总计") for v in r)],
        visible_range=[header_row,len(rows),len(head)])
    return preview,head,rows[header_row:],hidden,formula,pct,numeric

def mapping(pre,confirmed):
    if confirmed is None:
        check(not pre["ambiguous"] and not pre["missing"],"mapping","AMBIGUOUS_RATE" if pre["ambiguous"] else "MISSING_MAPPING",
              "Review preview and provide confirmed.json",3)
        return pre["columns"],{},{}
    whitelist(confirmed,{"source_hash","sheet","header_row","columns","confirmed","units","defaults"},"mapping")
    check(confirmed.get("confirmed") is True and all(confirmed.get(k)==pre[k] for k in ("source_hash","sheet"))
          and confirmed.get("header_row",1)==pre["header_row"],"mapping","STALE_MAPPING","Inspect and confirm again",3)
    cols=confirmed.get("columns")
    whitelist(cols,pre["types"],"columns")
    check(all(isinstance(v,str) and v in COLS for v in cols.values()) and len(set(cols.values()))==len(cols),"columns","DUPLICATE_COLUMN")
    defaults=confirmed.get("defaults",{})
    whitelist(defaults,COLS,"defaults")
    check({"sku","price"}<=set(cols.values()) and {"currency","referral_rate","ad_mode"}<=set(cols.values())|defaults.keys(),"columns","MISSING_MAPPING")
    units=confirmed.get("units",{})
    whitelist(units,cols,"units")
    for h,u in units.items():
        if cols[h] in RATES or cols[h]=="ad_value" and "ad_mode" not in cols and defaults.get("ad_mode")=="rate":
            kinds=set(pre["types"][h])
            check(not ("number" in kinds and kinds & {"percent","excel_percent"}),h,"AMBIGUOUS_RATE","Separate mixed percentage units",3)
        check(u in ("points","percent","fraction","amount","total"),h)
    for h,k in cols.items():
        if h.casefold()=="ad cost per unit":
            check(units.get(h)=="amount",h,"AD_BASIS_UNKNOWN","Confirm fixed unit amount",3)
        if h.casefold()=="ad spend":
            check(k=="ad_value" and units.get(h)=="total",h,"AD_BASIS_UNKNOWN","Use period spend with matching units",3)
        if h.casefold()=="tacos":
            check(k=="ad_value" and units.get(h) in ("fraction","points","percent"),h,"AD_BASIS_UNKNOWN","Confirm all-sales rate",3)
        check(h.casefold() not in ("acos","sales","revenue","asin","orders","amazon fees"),h,"AMBIGUOUS_FIELD","Supply unit fields",3)
    return cols,units,defaults

def convert(raw,units,styled):
    x={k:v for k,v in raw.items() if v!=""}
    for k,v in list(x.items()):
        if k in IDENT|{"currency","ad_mode"}:
            check(k not in styled,k,"AMBIGUOUS_RATE")
            continue
        u=units.get(k)
        rate=k in RATES or (k=="ad_value" and x.get("ad_mode")=="rate")
        if rate:
            check(u not in ("amount","total"),k,"AMBIGUOUS_RATE")
            if k in styled:
                check(u!="points",k,"AMBIGUOUS_RATE")
            elif v.endswith("%") or u=="points":
                check(u!="fraction" and re.fullmatch(r"\d+(\.\d+)?%?",v),k,"AMBIGUOUS_RATE")
                x[k]=format(D(v.removesuffix("%"))/100,"f")
            else:
                check(u=="fraction",k,"AMBIGUOUS_RATE","Confirm fraction or percentage points",3)
        else:
            check(k not in styled and u in (None,"amount","total"),k,"AMBIGUOUS_RATE")
            if "," in v:
                check(re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?",v),k,"AMBIGUOUS_AMOUNT")
                x[k]=v.replace(",","")
            if k=="units":
                check(re.fullmatch("[0-9]{1,13}",x[k]),k)
                x[k]=int(x[k])
    for k,u in units.items():
        if u=="total" and k in x:
            check(k=="ad_value" and x.get("ad_mode")=="fixed" and x.get("units") and re.fullmatch(r"\d{1,18}(\.\d{1,12})?",x[k]),k,"AD_BASIS_UNKNOWN")
            x[k]=format((D(x[k])/x["units"]).quantize(D("0.000000000001")),"f")
    return x
