"""本地创作草稿。输入与输出均为 UTF-8 JSON，不绑定、不提交、不覆盖。"""
import argparse
import json
import re
from pathlib import Path


def require(ok, message):
    if not ok:
        raise ValueError(message)


def text(d, k):
    v = d.get(k)
    require(isinstance(v, str) and v.strip(), '请填写 ' + k)
    return v.strip()


def rows(d, k):
    value = d.get(k)
    require(isinstance(value, list) and value and all(isinstance(x, dict) for x in value), k+' 需为非空记录列表')
    return value


def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as f:
        json.dump(obj, f, indent=2, ensure_ascii=False, allow_nan=False)
        f.write('\n')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('brief', type=Path)
    p.add_argument('--out', required=True, type=Path)
    a = p.parse_args()
    try:
        require(not a.out.exists(), '请使用新的输出路径')
        d = json.loads(a.brief.read_text(encoding='utf-8-sig'))
        require(isinstance(d, dict), '请输入对象')
        result = build(d)
        save(a.out, result)
        print(json.dumps({'output':str(a.out),'generation_tasks':0},ensure_ascii=False))
    except (ValueError, KeyError, TypeError, OSError) as e:
        p.error(str(e))


def timestamp(raw):
    m=re.fullmatch(r'(\d{2,}):([0-5]\d):([0-5]\d)(?:[.,](\d{1,3}))?',raw)
    require(m,'请按 HH:MM:SS 或 HH:MM:SS.mmm 录入时间码')
    h,minute,sec,ms=m.groups()
    return (int(h)*3600+int(minute)*60+int(sec))*1000+int((ms or '').ljust(3,'0'))


def build(d):
    order=['P0','P1','待复核','P2']
    issues=[]
    seen=set()
    for row in rows(d,'issues'):
        item=dict(row)
        uid=text(row,'id')
        require(uid not in seen,'问题编号重复')
        seen.add(uid)
        require(type(row.get('episode'))==int and row['episode']>0,'请给出正整数集号')
        for field in ['problem','fix','recheck']:
            text(row,field)
        level=text(row,'severity')
        require(level in order,'严重度应为 P0、P1、待复核或 P2')
        start,end=row.get('start'),row.get('end')
        if start and end:
            require(timestamp(end)>=timestamp(start),'结束时间早于开始时间')
        else:
            for v in (start,end):
                if v:
                    timestamp(v)
        if not (start and end and str(row.get('evidence') or '').strip() and row.get('verified') is True):
            item['severity']='待复核'
            item['missing']='核对起止时间码、原片证据和核实状态'
        issues.append(item)
    issues.sort(key=lambda r:(order.index(r['severity']),r['episode'],timestamp(r['start']) if r.get('start') else float('inf')))
    return dict(issues=issues,counts={p:sum(r['severity']==p for r in issues) for p in order},
                recheck=[dict(id=r['id'],episode=r['episode'],at=r.get('start'),criterion=r['recheck'],status='未复核') for r in issues],
                scope='仅整理审片记录。缺项待核实，未作平台通过判定。',generation_tasks=0)


if __name__ == "__main__":
    main()
