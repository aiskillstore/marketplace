"""Pure Decimal unit economics. Values stay unrounded until display."""
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
import re

getcontext().prec = 110
COST = "product freight fulfillment other storage return_loss".split()
RATES = {"referral_rate","promo_rate","target_margin"}
IDENT = {"sku","marketplace","period","basis"}
FIELDS = set(COST) | RATES | IDENT | {"price","units","fixed_total","ad_mode","ad_value","target_profit"}
STEPS = dict.fromkeys("USD EUR GBP CAD AUD".split(),"0.01") | {"JPY":"1"}
ZERO = D(0)

class Problem(Exception):
    def __init__(self, field, code="INVALID_VALUE", hint="Check the field against assets/base.json", exit=2):
        self.issue = dict(field=field,code=code,fix=hint)
        self.exit = exit
        super().__init__(code,field)

def check(ok,*args):
    if not ok:
        raise Problem(*args)

def whitelist(x, keys, field="item"):
    check(isinstance(x,dict),field)
    for key in x:
        check(key in keys,key,"UNKNOWN_FIELD")

def label(x,k):
    check(isinstance(x,str) and x.strip() and len(x)<=256 and not re.search(r"[\x00-\x1f\ufffe\uffff\ud800-\udfff]",x),k)
    return x.strip()

def number(v,k):
    check(isinstance(v,str) and re.fullmatch(r"[0-9]{1,18}(?:\.[0-9]{1,12})?",v),k,
          "INVALID_DECIMAL","Use a nonnegative decimal string, e.g. 0.15")
    return D(v)

def step_for(cur,step):
    check(isinstance(cur,str) and re.fullmatch("[A-Z]{3}",cur),"currency")
    step=number(step,"price_step")
    check(step>0,"price_step")
    return step.normalize() if step%1 else step.quantize(D(1))

def normalize(raw,price_only=False):
    whitelist(raw,FIELDS)
    x=raw.copy()
    for k in IDENT & x.keys():
        x[k]=label(x[k],k)
    check(x.get("basis","unspecified") in ("actual","planned","unspecified"),"basis")
    if "units" in x:
        check(type(x["units"]) is int and 0<=x["units"]<=10**12,"units")
    if "fixed_total" in x:
        check(not set(COST).intersection(x),"fixed_total","DOUBLE_COUNT","Supply combined or itemized costs separately")
    else:
        missing=[k for k in COST[:3] if k not in x]
        check(not missing,",".join(missing),"MISSING_COST","Supply each unit cost, including explicit zero")
    mode=x.get("ad_mode")
    check(mode in ("fixed","rate","included"),"ad_mode","AD_BASIS_UNKNOWN","Confirm unit spend or share of total SKU revenue",3)
    if mode=="included":
        check("fixed_total" in x and "ad_value" not in x,"ad_value","DOUBLE_COUNT","Use included only with fixed_total and omit ad_value")
    else:
        check("ad_value" in x,"ad_value","AD_BASIS_UNKNOWN","Enter a unit amount or all-sales ratio",3)
    check("referral_rate" in x,"referral_rate","MISSING_RATE","Confirm referral rate, even if zero")
    check(price_only or "price" in x,"price")
    for k in x.keys()-IDENT-{"units","ad_mode"}:
        x[k]=number(x[k],k)
        if k in RATES or (k=="ad_value" and mode=="rate"):
            check(x[k]<1,k,"AMBIGUOUS_RATE","Use a fraction below 1, e.g. 0.15",3)
    check(x.get("price",1)>0,"price")
    return x

def quote(d,b,step):
    if d<0 or (not d and b):
        return dict(theoretical_price=None,minimum_price=None,reason="NO_FEASIBLE_PRICE")
    # Exact integer division and multiplication avoid recurring-decimal ceil errors.
    n=b//(d*step) if b else ZERO
    p=max(step,n*step)
    if p*d<b:
        p+=step
    check(p*d>=b and (p==step or (p-step)*d<b),"price","VERIFICATION_FAILED","Check price precision",4)
    return dict(theoretical_price=b/d if d else ZERO,minimum_price=p)

def display(m,step,cur):
    prefix={"USD":"$","EUR":"€","GBP":"£","JPY":"¥"}.get(cur,cur+" ")
    result={}
    for k,v in m.items():
        if isinstance(v,dict):
            result[k]=display(v,step,cur)
        elif not isinstance(v,D):
            result[k]=v
        elif k in ("margin","roi","ad_limit_rate"):
            result[k]=str((v*100).quantize(D(".01"),rounding=ROUND_HALF_UP))+"%"
        else:
            rounded=(v/step).to_integral_value(rounding=ROUND_HALF_UP)*step
            result[k]=("-" if v<0 else "+" if v and not rounded else "")+prefix+format(abs(rounded).quantize(step),"f")
    return result

def calculate(x,step,cur):
    p=x.get("price")
    mode=x["ad_mode"]
    included=mode=="included"
    c=x.get("fixed_total",sum((x.get(i,ZERO) for i in COST),ZERO))
    r,q=x["referral_rate"],x.get("promo_rate",ZERO)
    a=x["ad_value"] if mode=="rate" else ZERO
    A=x["ad_value"] if mode=="fixed" else ZERO
    f,k=c+A,1-r-q-a
    reasons=[]
    if included or not c:
        reasons.append("ROI_BASIS_UNKNOWN" if included else "ZERO_BASIS")
    m=dict(break_even=quote(k,f,step),roi=None)
    needs=[]
    for key,d,b in (("target_profit",k,f+x.get("target_profit",ZERO)),("target_margin",k-x.get("target_margin",ZERO),f)):
        if key in x:
            goal=m[key+"_price"]=quote(d,b,step)
            needs.append(goal["minimum_price"])
    if len(needs)==2:
        m["joint_minimum_price"]=max(needs) if all(needs) else None
    if any(isinstance(v,dict) and v.get("reason") for v in m.values()):
        reasons.append("NO_FEASIBLE_PRICE")
    fees=dict(cost_basis=None if included else c,cost_total=c,fixed_with_ads=f)
    if p is not None:
        u=p*k-f
        fees.update(referral_fee=p*r,promo_fee=p*q,ad_cost=None if included else A+p*a)
        n=x.get("units")
        if n is None:
            reasons.append("MISSING_UNITS")
        limit=None if included else p*(1-r-q-x.get("target_margin",ZERO))-c
        floor=m["break_even"]["minimum_price"]
        m.update(unit_profit=u,margin=u/p,roi=u/c if c and not included else None,
                 revenue=p*n if n is not None else None,contribution=u*n if n is not None else None,
                 discount_room=max(ZERO,p-floor) if floor else None,required_raise=max(ZERO,floor-p) if floor else None,
                 ad_limit=limit,ad_limit_rate=limit/p if limit is not None else None,
                 performance="LOSS" if u<0 else "PROFIT" if u else "BREAK_EVEN",
                 below_target=("target_profit" in x and u<x["target_profit"]) or ("target_margin" in x and u<p*x["target_margin"]))
    else:
        reasons.append("NO_CURRENT_PRICE")
    omitted=[] if "fixed_total" in x else [i for i in COST[3:] if i not in x]
    return dict(sku=x.get("sku"),normalized_inputs=x,metrics=m,fee_breakdown=fees,
                display_values=display({**fees,**m},step,cur),coverage=dict(omitted=omitted,totals="units" in x and p is not None),
                reasons=reasons,currency=cur,price_step=step)
