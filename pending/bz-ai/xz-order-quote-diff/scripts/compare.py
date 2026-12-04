import json,sys
def run(x):
    if not isinstance(x, dict):
        return {"status": "INVALID_INPUT", "execute_order": False}
    if not isinstance(x.get("approved_quote"),dict) or not isinstance(x.get("order"),dict) or not isinstance(x.get("fields"),list) or not x["fields"] or any(not isinstance(k,str) or not k for k in x["fields"]):
        return {"status":"INVALID_INPUT","execute_order":False}
    a=x["approved_quote"]; b=x["order"]; result=[]
    for k in dict.fromkeys(x["fields"]):
        if k not in a or k not in b or a[k] is None or b[k] is None:status="UNKNOWN"
        elif type(a[k]) is type(b[k]) and a[k]==b[k]:status="MATCH"
        else:status="CHANGE"
        result.append({"field":k,"status":status,"quote":a.get(k),"order":b.get(k)})
    return {"status":"HUMAN_REVIEW" if any(r["status"]!="MATCH" for r in result) else "FIELDS_MATCH","fields":result,"execute_order":False}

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
