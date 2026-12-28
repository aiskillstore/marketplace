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
    from listing_plan import SETS, MODULES, CHANNEL
    product=text(d,'product')
    photo=text(d,'photo')
    platform=d.get('platform','custom')
    require(platform in CHANNEL,'平台应为 taobao / jd / amazon / shopify / custom')
    pick=d.get('selected','main')
    require(pick in SETS['set'],'请从五图中选一张作为视频首帧')
    approved=d.get('approved_frame')
    require(not approved or isinstance(approved,str),'请填入已确认首帧')
    items=[]
    for key in SETS['set']:
        name,instruction=MODULES[key]
        fact=d.get('fact','').strip() if key=='benefit' else ''
        status='待确认'
        if key=='benefit' and not fact:
            status='待补真实卖点'
        if approved and key==pick:
            status='复用已确认图'
        items.append(dict(id=key,name=name,status=status,reference=approved if key==pick and approved else photo,
                          prompt=f'{product}。沿用实拍图的包装、比例和标识。{instruction}{fact}' if status=='待确认' else None))
    shots={'main':'用柔和侧光勾出商品轮廓','detail':'沿当前细节缓慢平移','benefit':'保持卖点部位清晰，缓慢推近',
           'scene':'前景轻微移动，保持商品稳定','page':'横向平移后停在商品上'}
    video=dict(source=pick,frame=approved,seconds=5,status='待预览' if approved else '等待选图',
               prompt=f'{product}。0–2 秒保持构图，2–4 秒{shots[pick]}，最后一秒定格。只展示已知角度，不改包装文字。')
    return dict(product=product,platform=platform,check=CHANNEL[platform],images=items,video=video,generation_tasks=0,
                notice='核对同一 SKU 的真实照片与首帧，逐项确认。画面中的准确文字后期排版。')


if __name__ == "__main__":
    main()
