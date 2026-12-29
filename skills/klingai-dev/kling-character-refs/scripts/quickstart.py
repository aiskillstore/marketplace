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
    choices = {'三视图':('image','body-sheet','全身正面、侧面、背面等比例并列'),
               '表情图':('image','expression-sheet','同角度头肩四格，保持面部比例'),
               '换装图':('image','new-look','只调整衣着，固定五官、体态和发型'),
               '试镜视频':('trial',None,'单人定妆照起拍，5 秒固定机位')}
    items = d.get('items')
    require(isinstance(items,list) and items and all(v in choices for v in items),'请选择三视图、表情图、换装图或试镜视频')
    base=text(d,'character')
    out=[]
    for v in dict.fromkeys(items):
        action,view,prompt=choices[v]
        if v=='换装图':
            prompt+='，'+text(d,'outfit')
        if v=='表情图':
            emotions=d.get('expressions',['平静','喜悦','担忧','坚定'])
            require(isinstance(emotions,list) and len(emotions)==4 and all(isinstance(i,str) and i.strip() for i in emotions),'请填写四个表情')
            prompt+='，'+'、'.join(emotions)
        if v=='试镜视频':
            prompt+='，'+d.get('action','转身看向镜头，然后停住')
        out.append(dict(item=v,action=action,view=view,reference=d.get('anchor'),prompt=base+'。'+prompt,
                        prerequisite='可用文字或参考图单独出一页' if v=='三视图' else '核对已选定的单人定妆照与造型版本'))
    return dict(tasks=out,generation_tasks=0,notice='换装后先选定新造型，再用它派生表情和试镜。清单不代表批准。')


if __name__ == "__main__":
    main()
