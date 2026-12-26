"""Local CLI. Standard output is one UTF-8 JSON document."""
import argparse,csv,json,sys,uuid,shutil,tempfile
from datetime import datetime,timezone
from pathlib import Path
from collections import Counter
sys.dont_write_bytecode=True
from inputs import data,digest,parse,table,MAX,excel
from engine import Problem,check
from batch import process
from scenarios import run
from report import export
from verify import verify

def encode(v):
    return json.dumps(v,default=lambda n:format(n,"f"),ensure_ascii=True,allow_nan=False)

def write(path,v):
    path.write_text(encode(v),encoding="utf8")

def envelope():
    return dict(schema_version="1.0",run_id=uuid.uuid4().hex[:12],created=datetime.now(timezone.utc).isoformat(),
                status="ok",currency=None,items=[],groups=[],warnings=[],artifacts={},verification={})

class Parser(argparse.ArgumentParser):
    def error(self,msg):
        raise Problem("command","USAGE",msg)

def arguments():
    p=Parser()
    sub=p.add_subparsers(dest="cmd",required=True)
    sub.add_parser("doctor")
    for name in ("run","batch","inspect","verify"):
        s=sub.add_parser(name)
        if name=="run":
            group=s.add_mutually_exclusive_group(required=True)
            group.add_argument("--stdin",action="store_true")
            group.add_argument("--request",type=Path)
        else:
            s.add_argument("--input",type=Path,required=True)
        if name=="verify":
            s.add_argument("--run",type=Path,required=True)
        else:
            s.add_argument("--out",type=Path,required=name!="run")
        if name=="inspect":
            s.add_argument("--sheet")
            s.add_argument("--header-row",type=int,default=1)
        if name=="batch":
            s.add_argument("--preview",type=Path,required=True)
            s.add_argument("--mapping",type=Path)
        if name in ("run","batch"):
            s.add_argument("--format",choices=["xlsx","csv","json"],default="csv" if name=="batch" else "json")
    return p.parse_args()

def describe(r):
    counts=Counter(i["status"] for i in r["items"])
    r["counts"]={k:counts[k] for k in ("OK","UNIT_ONLY","REVIEW","INVALID","EXCLUDED")}
    r["issues"]=[]
    for i in r["items"]:
        if i["status"]!="OK":
            i["issue_id"]=len(r["issues"])+1
            r["issues"].append(dict(id=i["issue_id"],row=i["source_ref"]["row"],field="units" if i["status"]=="UNIT_ONLY" else "row",
                code=i["reasons"][0],impact="Unit only" if i["status"]=="UNIT_ONLY" else "Excluded",
                fix="Provide matching units" if i["status"]=="UNIT_ONLY" else "Inspect source row"))
            r["issues"][-1].update(i.get("issue",{}))
            r["issues"][-1].update(sheet=i["source_ref"]["sheet"],file=i["source_ref"].get("file"))
    if r["issues"]:
        r["status"]="partial" if counts["OK"]+counts["UNIT_ONLY"] else "needs_confirmation" if counts["REVIEW"] else "invalid_input"
        r["warnings"].append("Coverage limited. Check counts and issues before using totals.")
    omitted=sorted({k for i in r["items"] for k in i["coverage"].get("omitted",[])})
    if omitted:
        r["warnings"].append("Excluded where omitted: "+", ".join(omitted))

def execute(r,a):
    if a.cmd=="doctor":
        try:
            version=excel().__version__
        except Problem:
            version=None
        r.update(python=sys.version.split()[0],openpyxl=version,formats=["json","csv","tsv"]+(["xlsx"] if version else []),
                 limits="20 MiB input, 150 MiB expanded, 10000 data rows, 100 columns. Values only.")
        return 0
    if a.cmd=="verify":
        try:
            folder=a.run.resolve()
            path=folder/"result.json"
            check(not path.is_symlink(),"result")
            stored=json.loads(path.read_text("utf8"))
            r["verification"]=verify(stored,data(a.input),folder)
            for name,h in stored["artifacts"]["checksums"].items():
                file=folder/name
                check(file.resolve().parent==folder and not file.is_symlink() and digest(file.read_bytes())==h,"artifacts")
            r["run_id"]=stored["run_id"]
            return 0
        except Exception:
            raise Problem("report","VERIFICATION_FAILED","Use the original input and an unmodified run",4)
    path=a.request if a.cmd=="run" else a.input
    source=data(path) if path else sys.stdin.buffer.read(MAX+1)
    check(len(source)<=MAX,"input","UNSAFE_FILE","Limit input to 20 MiB",4)
    r["source_hash"]=digest(source)
    if a.cmd=="run":
        item=run(parse(source))
        r.update(items=[item],currency=item["currency"])
        if not a.out and path:
            a.out=Path("runs")/r["run_id"]
        check(a.out or a.format=="json","out","MISSING_OUTPUT","Use --out for attachments")
    else:
        if a.cmd=="inspect":
            r["preview"]=table(path,source,a.sheet,a.header_row)[0]
        else:
            prev=parse(data(a.preview))
            check(isinstance(prev,dict) and prev.get("source_hash")==r["source_hash"],"preview","STALE_MAPPING","Inspect this file again",3)
            info=table(path,source,prev.get("sheet"),prev.get("header_row"))
            check(prev==info[0],"preview","STALE_MAPPING","Recreate preview from source",3)
            mapping=parse(data(a.mapping)) if a.mapping else None
            items,groups=process(info,mapping,path.name)
            currencies={g["currency"] for g in groups}
            r.update(preview=prev,mapping=mapping,items=items,groups=groups,extension=path.suffix.lower(),
                     currency=next(iter(currencies)) if len(currencies)==1 else None)
    if a.cmd!="inspect":
        describe(r)
    if not a.out:
        r["verification"]=verify(r,source,None)
        return 0
    target=a.out.absolute()
    check(not any(p.is_symlink() for p in (target,*target.parents)),"out","UNSAFE_FILE","Choose a local directory",4)
    if target.exists():
        target=target.with_name(target.name+"-"+r["run_id"])
    target.parent.mkdir(parents=True,exist_ok=True)
    temp=Path(tempfile.mkdtemp(dir=target.parent))
    try:
        r["artifacts"]["directory"]=str(target)
        if a.cmd=="inspect":
            write(temp/"preview.json",r["preview"])
            r["artifacts"]["preview"]="preview.json"
        else:
            write(temp/"issues.json",r["issues"])
            reports=export(r,temp,a.format) if a.format!="json" and r["status"] in ("ok","partial") else []
            r["artifacts"].update(reports=reports,issues="issues.json",result="result.json",verification="verification.json",
                checksums={name:digest((temp/name).read_bytes()) for name in reports+["issues.json"]})
            write(temp/"result.json",r)
            r["verification"]=verify(json.loads((temp/"result.json").read_text("utf8")),source,temp)
            write(temp/"verification.json",r["verification"])
            write(temp/"result.json",r)
        check(not path or digest(data(path))==r["source_hash"],"input","STALE_MAPPING","Reinspect changed source",3)
        check(not target.exists(),"out","OUTPUT_CONFLICT")
        temp.rename(target)
    finally:
        if temp.exists():
            shutil.rmtree(temp)
    return {"needs_confirmation":3,"invalid_input":2}.get(r["status"],0)

if __name__=="__main__":
    r=envelope()
    try:
        code=execute(r,arguments())
    except Exception as e:
        if isinstance(e,Problem):
            err=e
        elif isinstance(e,OSError):
            err=Problem("path","IO_ERROR","Check read access and choose a writable output directory",5)
        elif isinstance(e,(ValueError,UnicodeError,csv.Error,RecursionError)):
            err=Problem("input","INVALID_FORMAT","Check UTF-8 encoding, JSON syntax and values")
        else:
            err=Problem("runtime","PROCESSING_FAILED","Check the input and environment",5)
        code=err.exit
        r=envelope()
        r.update(status={2:"invalid_input",3:"needs_confirmation",4:"blocked",5:"environment_error"}[code],error=err.issue)
    print(encode(r))
    sys.exit(code)
