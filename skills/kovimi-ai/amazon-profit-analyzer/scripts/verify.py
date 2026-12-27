"""Independent arithmetic audit. Do not import batch, scenarios, report or calculator."""
import csv,json
from pathlib import Path
from decimal import Decimal as D
from collections import Counter
from inputs import data,digest,safe_book,table,Problem

def require(ok):
    if not ok:
        raise Problem("report","VERIFICATION_FAILED","Quarantine this run and regenerate from the original",4)

def eq(a,b,excel=False):
    if b is None:
        require(a is None or a=="")
    elif isinstance(b,(D,int)) and not isinstance(b,bool):
        v=D(str(a))
        require(v==b or (excel and abs(v-b)<=abs(b)*D("1e-14") and v*b>0))
    else:
        require(a==b)

def audit(item):
    x=item["normalized_inputs"]
    m=item["metrics"]
    bundled=x["ad_mode"]=="included"
    cost=D(x["fixed_total"]) if "fixed_total" in x else sum(D(x.get(k,0)) for k in ("product","freight","fulfillment","other","storage","return_loss"))
    rate=D(x["referral_rate"])+D(x.get("promo_rate",0))
    fixed=cost
    if x["ad_mode"]=="rate":
        rate+=D(x["ad_value"])
    elif not bundled:
        fixed+=D(x["ad_value"])
    eq(item["fee_breakdown"]["cost_total"],cost)
    for key in ("break_even","target_margin_price","target_profit_price"):
        if key not in m:
            continue
        q=m[key]["minimum_price"]
        extra=D(x["target_profit"]) if key=="target_profit_price" else 0
        margin=D(x["target_margin"]) if key=="target_margin_price" else 0
        if q is None:
            require(rate+margin>1 or rate+margin==1 and fixed+extra>0)
        else:
            p,s=D(q),D(item["price_step"])
            def valid(p):
                return p>0 and p-p*rate-fixed>=p*margin+extra
            require(p%s==0 and valid(p) and not valid(p-s))
    if "price" not in x:
        return
    p=D(x["price"])
    profit=p-rate*p-fixed
    eq(item["fee_breakdown"]["referral_fee"],p*D(x["referral_rate"]))
    eq(item["fee_breakdown"]["promo_fee"],p*D(x.get("promo_rate",0)))
    eq(item["fee_breakdown"]["ad_cost"],None if bundled else D(x["ad_value"])*(p if x["ad_mode"]=="rate" else 1))
    eq(m["unit_profit"],profit)
    eq(m["margin"],profit/p)
    eq(m["roi"],profit/cost if cost and not bundled else None)
    n=x.get("units")
    eq(m["revenue"],p*n if n is not None else None)
    eq(m["contribution"],profit*n if n is not None else None)
    return p,profit,cost,bundled

def check_results(result,source,folder):
    require(digest(source)==result["source_hash"])
    items=result["items"]
    pre=result.get("preview")
    if pre:
        info,headers,raw,hidden,formulas,_,_=table("input"+result["extension"],source,pre["sheet"],pre["header_row"])
        require(len(raw)==len(items))
        require(Counter(i["status"] for i in items)==Counter(result["counts"]))
        cols=(result.get("mapping") or pre)["columns"]
        keys=[]
        for n,(r,i) in enumerate(zip(raw,items),pre["header_row"]+1):
            ref=i["source_ref"]
            require(ref["row"]==n and ref["sheet"]==info["sheet"])
            values={k:r[headers.index(h)] if headers.index(h)<len(r) else "" for h,k in cols.items()}
            require(values==i["raw_values"])
            excluded=n in hidden or not any(r) or n in info["total_candidates"]
            require(excluded==(i["status"]=="EXCLUDED"))
            if not excluded:
                defaults=(result.get("mapping") or {}).get("defaults",{})
                key=tuple(values.get(k) or defaults.get(k,"unspecified") for k in ("marketplace","period","currency","sku"))
                keys.append(key)
                if i["status"] in ("OK","UNIT_ONLY"):
                    x=i["normalized_inputs"]
                    require(n not in formulas and tuple(x[k] for k in ("marketplace","period","currency","sku"))==key)
                    require((i["status"]=="OK")==("units" in x))
                    for k,v in values.items():
                        if not v or k in ("sku","marketplace","period","basis","currency","ad_mode"):
                            continue
                        unit=i.get("input_units",{}).get(k)
                        val=D(v.rstrip("%").replace(",",""))
                        if v.endswith("%") or unit=="points":
                            val/=100
                        if unit=="total":
                            val=(val/x["units"]).quantize(D(".000000000001"))
                        eq(x[k],val)
        duplicates={k for k,v in Counter(keys).items() if v>1}
    else:
        require(len(items)==1 and items[0]["raw_values"]==json.loads(source.decode("utf-8-sig"))["item"])
        for k,v in items[0]["raw_values"].items():
            expected=v.strip() if k in ("sku","marketplace","period","basis","ad_mode") else D(v)
            eq(items[0]["normalized_inputs"][k],expected)
    sums={}
    for i in items:
        if i["status"] not in ("OK","UNIT_ONLY"):
            require(not i["metrics"])
            continue
        value=audit(i)
        for t in i.get("scenarios",[])+i.get("sensitivity",[]):
            audit(t)
            eq(t["unit_delta"],D(t["metrics"]["unit_profit"])-value[1])
        if pre:
            x=i["normalized_inputs"]
            require(tuple(x[k] for k in ("marketplace","period","currency","sku")) not in duplicates)
            key=tuple(x[k] for k in ("currency","marketplace","period","basis"))
            s=sums.setdefault(key,[0,0,D(0),D(0),D(0),False,0,0])
            p,u,c,inc=value
            s[7]+=int(u<0)
            if "units" in x:
                n=x["units"]
                s[0]+=1
                s[1]+=n
                s[2]+=n*p
                s[3]+=n*u
                s[4]+=n*c
                s[5]|=bool(n and inc)
            else:
                s[6]+=1
    for g in result["groups"]:
        count,n,r,u,c,inc,missing,loss=sums.pop(tuple(g[k] for k in ("currency","marketplace","period","basis")))
        for field,v in dict(included=count,units=n if count else None,revenue=r if count else None,
                contribution=u if count else None,margin=u/r if r else None,roi=u/c if c and not inc else None,
                unit_only=missing,losses=loss).items():
            eq(g[field],v)
    require(not sums)
    for name in result["artifacts"].get("reports",[]):
        require(Path(name).name==name and ":" not in name and "/" not in name and "\\" not in name)
        path=folder/name
        require(not path.is_symlink() and path.resolve().parent==folder.resolve())
        if name.endswith(".xlsx"):
            book=safe_book(path.read_bytes())
            require({"SKU Detail","Summary","Issues","Assumptions"}<=set(book.sheetnames))
            sheets={s.title:list(s.values) for s in book}
            book.close()
        else:
            with path.open(encoding="utf-8-sig",newline="") as f:
                sheets={path.stem:list(csv.reader(f))}
        for title,rs in sheets.items():
            if title not in ("Summary","SKU Detail","Scenarios"):
                continue
            records=[dict(zip(rs[0],row)) for row in rs[1:]]
            expected=result["groups"] if title=="Summary" else items
            if title=="SKU Detail":
                require(len(rs[0])==len(set(rs[0])))
            if title=="Summary" and not expected:
                continue
            if title=="Scenarios":
                expected=[t for i in items for t in [i]+i.get("scenarios",[])+i.get("sensitivity",[])]
            require(len(records)==len(expected))
            for row,i in zip(records,expected):
                if title=="Summary":
                    for k in ("currency","marketplace","period","basis","included","unit_only","units","losses","revenue","contribution","margin","roi"):
                        v=i[k]
                        if k in ("revenue","contribution","margin","roi") and v is not None:
                            v=D(v)
                        if isinstance(v,str) and name.endswith(".csv") and v.startswith(("+","-","@","=")):
                            v="'"+v
                        eq(row[k],v,True)
                else:
                    if title=="SKU Detail":
                        eq(row["row"],i["source_ref"]["row"])
                        eq(row["status"],i["status"])
                        eq(row["currency"],i.get("currency"))
                        for k in ("referral_fee","promo_fee","ad_cost","cost_basis","cost_total"):
                            v=i["fee_breakdown"].get(k)
                            eq(row[k],D(v) if v is not None else None,True)
                        sku=i["sku"]
                        if sku and name.endswith(".csv") and sku.startswith(("+","-","@","=")):
                            sku="'"+sku
                        eq(row["sku"],sku)
                    for k in (["unit_profit","margin","roi"]+([] if title=="Scenarios" else ["revenue","contribution"])):
                        v=i["metrics"].get(k)
                        eq(row[k],D(v) if v is not None else None,True)
    return dict(passed=True,rows=len(items),groups=len(result["groups"]),reports=len(result["artifacts"].get("reports",[])))

def verify(result,source,folder):
    try:
        return check_results(result,source,folder)
    except Exception:
        require(False)
