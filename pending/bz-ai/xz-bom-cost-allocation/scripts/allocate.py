import json,sys
from decimal import Decimal, InvalidOperation, ROUND_DOWN
def run(x):
    try:
        total=Decimal(str(x["shared_cost"]))
        if not total.is_finite() or total<0 or total.quantize(Decimal(".01"))!=total: raise ValueError()
        rows=x["weights"]; seen=set(); weights=[]
        for r in rows:
            k=r["id"];w=Decimal(str(r["weight"]))
            if not isinstance(k,str) or not k or k in seen or not w.is_finite() or w<0:raise ValueError()
            seen.add(k);weights.append((k,w))
        denom=sum((w for k,w in weights),Decimal(0))
        if denom<=0:raise ValueError()
        raw=[(k,total*w/denom) for k,w in weights]
        vals={k:v.quantize(Decimal(".01"),rounding=ROUND_DOWN) for k,v in raw}
        cents=int((total-sum(vals.values()))*100)
        ranked=sorted(raw,key=lambda a:(-(a[1]-vals[a[0]]),a[0]))
        for k,_ in ranked[:cents]: vals[k]+=Decimal(".01")
        assert sum(vals.values())==total
        return {"status":"REVIEW","allocations":[{"id":k,"cost":format(vals[k],".2f")} for k in sorted(vals)],"allocated_total":format(sum(vals.values()),".2f"),"posted":False}
    except (KeyError,TypeError,ValueError,InvalidOperation,AttributeError):return {"status":"INVALID_INPUT","posted":False}

if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        if len(sys.argv) != 2 or not sys.argv[1].strip():
            raise ValueError("missing_arg")
        with open(sys.argv[1], encoding="utf-8-sig") as f:
            payload = json.load(f)
        out = run(payload)
    except (IndexError, OSError, ValueError, TypeError):
        out = {"status": "INVALID_INPUT"}
    print(json.dumps(out, ensure_ascii=False, indent=2))
