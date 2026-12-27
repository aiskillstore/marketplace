from engine import D,IDENT,FIELDS,STEPS,check,whitelist,label,step_for,normalize,calculate

def run(req):
    whitelist(req,{"schema_version","currency","price_step","task","item","assumptions","scenarios","sensitivity"},"request")
    task=req.get("task")
    cur=req.get("currency")
    check(req.get("schema_version")=="1.0","schema_version")
    check(task in ("price","analyze","scenario"),"task")
    check(isinstance(cur,str),"currency")
    step=step_for(cur,req.get("price_step",STEPS.get(cur)))
    raw=req.get("item")
    x=normalize(raw,task=="price")
    base=calculate(x,step,cur)
    base.update(status="OK",raw_values=raw,source_ref={"row":1,"sheet":"JSON"})
    assumptions=req.get("assumptions",[])
    check(isinstance(assumptions,list) and len(assumptions)<=50,"assumptions")
    base["assumptions"]=[label(v,"assumptions") for v in assumptions]
    sc=req.get("scenarios",[])
    check(isinstance(sc,list) and ((task=="scenario" and 1<=len(sc)<=10) or
        (task!="scenario" and "scenarios" not in req)),"scenarios")
    names={"baseline"}
    def variant(name,changes,y):
        t=calculate(y,step,cur)
        m,b=t["metrics"],base["metrics"]
        t.update(name=name,changes=changes,unit_delta=m["unit_profit"]-b["unit_profit"],
                 margin_delta_pp=(m["margin"]-b["margin"])*100,
                 roi_delta_pp=(m["roi"]-b["roi"])*100 if None not in (m["roi"],b["roi"]) else None,
                 units_unchanged="units" not in changes)
        return t
    base["scenarios"]=[]
    for entry in sc:
        whitelist(entry,{"name","overrides"},"scenario")
        name=label(entry.get("name"),"name")
        check(name.casefold() not in names,"name")
        names.add(name.casefold())
        changes=entry.get("overrides")
        whitelist(changes,FIELDS-IDENT,"overrides")
        check(changes,"overrides")
        if changes.get("ad_mode",x["ad_mode"])!=x["ad_mode"]:
            check("included" not in (x["ad_mode"],changes["ad_mode"]) and "ad_value" in changes,
                  "ad_mode","AD_BASIS_UNKNOWN","Separate included ads before changing mode",3)
        base["scenarios"].append(variant(name,changes,normalize(raw|changes)))
    check(type(req.get("sensitivity",False)) is bool,"sensitivity")
    if req.get("sensitivity"):
        check("price" in x,"price")
        tests=[]
        for key,change in [("price","-5%"),("price","+5%"),("product","+10%"),("freight","+10%"),("ad_value","+10%")]:
            if key not in x:
                base["reasons"].append("SKIPPED_MISSING_"+key)
                continue
            if key=="ad_value" and x["ad_mode"]=="rate":
                value=x[key]+D(".02")
                change="+2pp"
                if value>=1:
                    base["reasons"].append("SKIPPED_RATE_LIMIT")
                    continue
            else:
                value=x[key]*(1+D(change[:-1])/100)
            ch={key:value}
            tests.append(variant(key+change,ch,x|ch))
        base["sensitivity"]=sorted(tests,key=lambda t:t["unit_delta"])
    return base
