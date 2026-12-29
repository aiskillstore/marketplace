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


def split_script(script):
    # Quoted dialogue remains a single beat, including punctuation inside the quote.
    buf=''
    closing=[]
    pairs={'“':'”','「':'」','『':'』','‘':'’','"':'"'}
    for ch in script:
        buf+=ch
        if closing and ch==closing[-1]:
            closing.pop()
        elif ch in pairs:
            closing.append(pairs[ch])
        if not closing and (ch in '。！？!?\n' or (ch in '”」』"' and len(buf)>1 and buf[-2] in '。！？!?')):
            if buf.strip():
                yield buf.strip()
            buf=''
    if buf.strip():
        yield buf.strip()


def build(d):
    import project
    import sequence
    shots=[]
    scene=d.get('scene','待确认场景')
    for line in split_script(text(d,'script')):
        if re.match(r'^(场景[：:]|INT\.|EXT\.|第.{1,5}场)',line):
            scene=line
            continue
        i=len(shots)+1
        spoken=bool(re.search(r'[“「『"]|^[^：:]{1,12}[：:]',line))
        close=bool(re.search('手指|钥匙|纸条|按钮|特写|细节',line))
        camera='平视近景' if spoken else '细节特写' if close else '中景交代站位'
        shots.append(dict(id=f'S{i:02d}',source=line,scene=scene,purpose='人物表达' if spoken else '展示关键细节' if close else '交代动作',
            description=line+'（按原文表演，核对视线与反应）' if spoken else line,
            camera=camera,movement='固定',opening=scene+'，'+camera,dialogue=line if spoken else '',
            seconds=max(3,min(15,(len(line)+3)//4)) if spoken else 5,sound='',refs=[],
            keyframe_reason='确认开场位置' if i==1 else '',clip_id=f'C{i:02d}'))
    doc=dict(title=text(d,'title'),style=d.get('style',''),aspect_ratio=d.get('aspect_ratio','16:9'),assets={},shots=shots)
    project.validate(doc)
    sequence.groups(doc)
    return doc


if __name__ == "__main__":
    main()
