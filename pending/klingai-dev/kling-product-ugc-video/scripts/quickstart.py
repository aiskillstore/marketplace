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
    p=text(d,'product')
    point=text(d,'fact')
    action=text(d,'use')
    mode=text(d,'mode')
    scripts={
        '开箱':[('包装正面入镜，手指离开标识',f'今天拆开这款{p}。'),('按实际开合方向拆开包装，展示实物',f'先看实物，{point}。'),('将商品举到镜头前展示使用步骤',f'用的时候，{action}。')],
        '试用':[('在真实使用环境中摆好商品',f'{p}怎么用？'),('固定机位拍清动作起止',action),('切近景展示有依据的细节',f'留意这个细节，{point}。')],
        '测评':[('展示商品全貌和测试条件',f'这次只看{p}的一个特点，{point}。'),('实拍操作过程，不剪去关键步骤',action),('保留真实结果画面，缺少证据就暂停',d.get('result') or None)],
        '真人口播':[('人物正对镜头，商品放在身侧',f'想了解{p}？我演示给你看。'),('手部特写，边说边做',action),('回到人物半身，指向实际细节',f'这里可以看到，{point}。')]}
    require(mode in scripts,'请选择开箱、试用、测评或真人口播')
    beats=[dict(shot=f'S{i+1:02d}',seconds=[i*5,(i+1)*5],visual=v,voice=line,
                prompt=f'{p}，{v}。'+(action if i==1 else '保持包装和外观一致。') if line else None)
           for i,(v,line) in enumerate(scripts[mode])]
    return dict(mode=mode,shots=beats,generation_tasks=0,missing=[] if beats[-1]['voice'] else ['补充实际测评结果及证据，暂不生成结论'],
                review='画面、口播分栏核对。配音独立确认，生成的演示画面不能作为真实测评证据。')


if __name__ == "__main__":
    main()
