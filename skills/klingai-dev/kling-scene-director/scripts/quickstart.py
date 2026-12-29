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


def build(d):
    shots=rows(d,'shots')
    require(len(shots)>=2,'至少输入两镜')
    seen=set()
    latest={}
    issues=[]
    for s in shots:
        sid=text(s,'id')
        require(sid not in seen,'镜号重复')
        seen.add(sid)
        current=set()
        for actor in rows(s,'characters'):
            name=text(actor,'name')
            require(name not in current,'同镜人物重复')
            current.add(name)
            left, right=actor.get('start'),actor.get('end')
            require(isinstance(left,dict) and isinstance(right,dict),'需要角色首尾状态')
            prev=latest.get(name)
            for field in ('face','hair','costume','prop','hand','pose','direction'):
                if prev:
                    compare(issues,name,"跨镜",prev[0],sid,prev[1],left,field,actor.get('cut_reason',{}))
                if field in ('face','hair','costume'):
                    compare(issues,name,'镜内',sid,sid,left,right,field,actor.get('change_reason',{}))
                elif not left.get(field) or not right.get(field):
                    issues.append(dict(character=name,shot=sid,field=field,status='标注待补'))
            latest[name]=(sid,right)
    return dict(issues=issues,shots=len(shots),generation_tasks=0,
                scope='按填写的状态核对，不自动识别人脸。计划内变化也需核实画面。')


def compare(issues,name,tag,old,new,a,b,field,reasons):
    x,y=a.get(field),b.get(field)
    if x and x==y:
        return
    reason=reasons.get(field)
    issues.append(dict(character=name,scope=tag,previous=old,shot=new,field=field,before=x,after=y,
                       status='标注待补' if not x or not y else '有意变化待核对' if reason else '检查连续性',
                       reason=reason))


if __name__ == "__main__":
    main()
