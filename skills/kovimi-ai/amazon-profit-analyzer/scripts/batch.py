from collections import Counter,defaultdict
from engine import Problem,check,normalize,calculate,step_for,STEPS,D
from inputs import convert,mapping

def aggregate(items):
    buckets=defaultdict(list)
    for i in items:
        if i["status"] in ("OK","UNIT_ONLY"):
            buckets[tuple(i["normalized_inputs"][k] for k in ("currency","marketplace","period","basis"))].append(i)
    groups=[]
    for key,rows in sorted(buckets.items()):
        full=[i for i in rows if i["status"]=="OK"]
        def total(k):
            return sum((i["metrics"][k] for i in full),D(0)) if full else None
        rev,profit=total("revenue"),total("contribution")
        cost=sum((i["fee_breakdown"]["cost_total"]*i["normalized_inputs"]["units"] for i in full),D(0))
        unknown=any(i["normalized_inputs"]["units"] and i["fee_breakdown"]["cost_basis"] is None for i in full)
        losses=[i for i in rows if i["metrics"]["unit_profit"]<0]
        def rank(rs,k):
            return [i["source_ref"]["row"] for i in sorted(rs,key=lambda i:i["metrics"][k]) if i["metrics"][k]<0]
        groups.append(dict(currency=key[0],marketplace=key[1],period=key[2],basis=key[3],
            included=len(full),unit_only=len(rows)-len(full),losses=len(losses),
            units=sum(i["normalized_inputs"]["units"] for i in full) if full else None,
            revenue=rev,contribution=profit,margin=profit/rev if rev else None,roi=profit/cost if cost and not unknown else None,
            reasons=(["ROI_BASIS_UNKNOWN"] if unknown else ["ZERO_BASIS"] if not cost else [])+([] if rev else ["NO_REVENUE"]),
            unit_loss_rows=rank(losses,"unit_profit"),total_loss_rows=rank(full,"contribution"),
            omitted=sorted(set(k for i in rows for k in i["coverage"]["omitted"]))))
    return groups

def process(table,confirmed,filename):
    pre,head,rows,hidden,formula,pct,numeric=table
    cols,units,defaults=mapping(pre,confirmed)
    idx={k:head.index(h) for h,k in cols.items()}
    hints={cols[h]:v for h,v in units.items()}
    items=[]
    counts=Counter()
    for n,row in enumerate(rows,pre["header_row"]+1):
        raw={k:row[j] if j<len(row) else "" for k,j in idx.items()}
        x={k:str(v) for k,v in defaults.items()}|{k:v for k,v in raw.items() if v}
        for k in ("marketplace","period","basis"):
            x.setdefault(k,"unspecified")
        item=dict(source_ref=dict(file=filename,sheet=pre["sheet"],row=n),sku=x.get("sku"),raw_values=raw,
                  normalized_inputs={},fee_breakdown={},metrics={},display_values={},coverage={},reasons=[])
        items.append(item)
        if n in hidden or not any(row) or n in pre["total_candidates"]:
            item.update(status="EXCLUDED",reasons=["HIDDEN" if n in hidden else "TOTAL_OR_EMPTY"])
            continue
        key=tuple(x.get(k) for k in ("marketplace","period","currency","sku"))
        item["_key"]=key
        counts[key]+=1
        item["_values"]=x
        item["_width"]=len(row)
    for i in items:
        if "_key" not in i:
            continue
        x=i.pop("_values")
        width=i.pop("_width")
        key=i.pop("_key")
        n=i["source_ref"]["row"]
        try:
            check(key[-1],"sku","MISSING_SKU")
            check(counts[key]==1,"sku","DUPLICATE_SKU","Resolve every occurrence before importing",3)
            check(n not in formula,"row","FORMULA_OR_ERROR","Export a values-only workbook",3)
            check(width<=len(head),"row","EXTRA_COLUMNS")
            check((n,idx["sku"]) not in numeric or len(key[-1])<=15,"sku","LONG_NUMERIC_SKU","Provide identifier as text",3)
            for k,v in defaults.items():
                check(not raw_conflict(i["raw_values"].get(k),v),k,"DEFAULT_CONFLICT","Confirm row-specific value",3)
            local=hints.copy()
            for k in defaults:
                if not i["raw_values"].get(k) and (k.endswith("_rate") or k=="target_margin" or k=="ad_value" and x.get("ad_mode")=="rate"):
                    local[k]="fraction"
            styled={k for k,j in idx.items() if (n,j) in pct}
            i["input_units"]=local|dict.fromkeys(styled,"excel_percent")
            y=convert(x,local,styled)
            cur=y.pop("currency",None)
            step=step_for(cur,y.pop("price_step",STEPS.get(cur)))
            val=normalize(y)
            i.update(calculate(val,step,cur))
            val.update(currency=cur,price_step=step)
            i["status"]="OK" if "units" in val else "UNIT_ONLY"
        except Problem as error:
            i.update(status="REVIEW" if error.exit==3 else "INVALID",issue=error.issue,reasons=[error.issue["code"]])
    groups=aggregate(items)
    return items,groups

def raw_conflict(value,default):
    return bool(value and value!=str(default))
