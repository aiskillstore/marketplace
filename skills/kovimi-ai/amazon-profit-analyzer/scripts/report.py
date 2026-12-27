"""Create static snapshots. Keep seller-supplied strings literal."""
import csv
from decimal import Decimal
from datetime import datetime,timezone
from inputs import excel
from engine import COST

def scalar(v):
    if isinstance(v,list):
        return ", ".join(map(str,v))
    return v

def tables(result):
    summary=result["groups"] or [{"currency":result["currency"],"status":result["status"],"scope":"See SKU Detail"}]
    detail=[]
    variants=[]
    for i in result["items"]:
        x=i["normalized_inputs"]
        ref=i["source_ref"]
        m=i["metrics"]
        row=dict(file=ref.get("file"),sheet=ref["sheet"],row=ref["row"],sku=i["sku"],currency=i.get("currency"),
                 status=i["status"],issue=i.get("issue_id"),reasons=i["reasons"])
        for k in ["marketplace","period","basis","price_step","price","units",*COST,"fixed_total","referral_rate","promo_rate","ad_mode","ad_value","target_margin","target_profit"]:
            row[k]=i.get("price_step") if k=="price_step" else x.get(k)
        for k in ["referral_fee","promo_fee","ad_cost","cost_basis","cost_total","fixed_with_ads"]:
            row[k]=i["fee_breakdown"].get(k)
        for k in ["unit_profit","margin","roi","performance","below_target","revenue","contribution","break_even","target_margin_price","target_profit_price","joint_minimum_price","discount_room","required_raise","ad_limit","ad_limit_rate"]:
            v=m.get(k)
            row[k]=v.get("minimum_price") if isinstance(v,dict) else v
        row["omitted"]=i["coverage"].get("omitted")
        detail.append(row)
        if i.get("scenarios") or i.get("sensitivity"):
            for t in [i]+i.get("scenarios",[])+i.get("sensitivity",[]):
                z=t["metrics"]
                variants.append(dict(sku=i["sku"],currency=i["currency"],name=t.get("name","Baseline"),
                    changes=", ".join(f"{k}={v}" for k,v in t.get("changes",{}).items()),price=t["normalized_inputs"]["price"],
                    unit_profit=z["unit_profit"],margin=z["margin"],roi=z["roi"],break_even=z["break_even"]["minimum_price"],
                    unit_delta=t.get("unit_delta",0),margin_delta_pp=t.get("margin_delta_pp",0),roi_delta_pp=t.get("roi_delta_pp")))
    notes=dict(version="1.0.0",created=result["created"],scope=str(result["counts"]),source_hash=result["source_hash"],
        snapshot="Editable snapshot. Rerun after changing inputs.",profit="Contribution after entered costs only. Paid unit price, constant rates.",
        roi="Contribution / non-ad costs. Unknown for bundled ads or zero basis.",
        grouping="Currency, marketplace, period and actual/planned basis. See Summary and SKU Detail.",
        missing="Missing units excluded from totals. Omitted optional costs treated as zero. See omitted column.",
        rounding="Raw amounts retained. Display half up, minimum prices rounded up by step. JSON is authoritative.",
        sensitivity="Optional independent shocks. Unchanged inputs held constant. No demand prediction.",
        assumptions=", ".join(result["items"][0].get("assumptions",[])) if result["items"] else "",
        credit="Prepared with Amazon Profit Analyzer by Kovimi AI")
    return {"Summary":summary,"SKU Detail":detail,**({"Scenarios":variants} if variants else {}),
            "Issues":result["issues"] or [dict(row=None,field=None,code="None",impact=None,fix=None)],
            "Assumptions":[dict(topic=k,value=v) for k,v in notes.items()]}

def csv_safe(v):
    if isinstance(v,str) and v.lstrip().startswith(("=","-","+","@")):
        return "'"+v
    return v

def export(result,folder,fmt):
    rows=tables(result)
    if fmt=="csv":
        paths=[]
        for name,rs in rows.items():
            path=folder/(name+".csv")
            with path.open("x",encoding="utf-8-sig",newline="") as f:
                writer=csv.writer(f)
                writer.writerow(rs[0])
                writer.writerows([csv_safe(scalar(v)) for v in r.values()] for r in rs)
            paths.append(path.name)
        return paths
    lib=excel()
    w=lib.Workbook()
    w.remove(w.active)
    for name,rs in rows.items():
        s=w.create_sheet(name)
        keys=list(rs[0])
        s.append(keys)
        s.freeze_panes="B2"
        for j,key in enumerate(keys,1):
            c=s.cell(1,j)
            c.fill=lib.styles.PatternFill("solid",fgColor="163957")
            c.font=lib.styles.Font(color="FFFFFF",bold=True)
            s.column_dimensions[c.column_letter].width=95 if key=="value" else 44 if key in ("fix","changes","reasons","omitted") else max(16,len(key)+3)
        for row_index,r in enumerate(rs,2):
            s.append([scalar(r[k]) for k in keys])
            for j,k in enumerate(keys,1):
                cell=s.cell(row_index,j)
                if isinstance(cell.value,str):
                    cell.data_type="s"
                if isinstance(cell.value,Decimal):
                    rate=k in ("margin","roi","referral_rate","promo_rate","target_margin","ad_limit_rate") or k=="ad_value" and r.get("ad_mode")=="rate"
                    cell.number_format="0.00%" if rate else "#,##0.00##########;[Red]-#,##0.00##########"
                if k in ("performance","status") and cell.value in ("LOSS","INVALID","REVIEW"):
                    cell.font=lib.styles.Font(color="A12626",bold=True)
        s.auto_filter.ref=s.dimensions
    path=folder/("amazon-profit-"+result["run_id"]+".xlsx")
    w.save(path)
    return [path.name]
