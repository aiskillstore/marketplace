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
    mode=text(d,'mode')
    formats={'文生视频':[], '图生视频':['first'], '首尾帧转场':['first','last']}
    require(mode in formats,'请选文生视频、图生视频或首尾帧转场')
    keys=formats[mode]
    require(not any(d.get(k) and k not in keys for k in ('first','last')),'素材与模式不符，请核对首尾帧')
    frames={k:text(d,k) for k in keys}
    seconds=d.get('seconds',5)
    resolution=d.get('resolution','1080p')
    require(type(seconds)==int and 3<=seconds<=45 and resolution in ('480p','1080p'),'核对时长和清晰度')
    prefix={'文生视频':'从文字描述的场景开始。','图生视频':'保持首帧主体、机位和光线连续。','首尾帧转场':'从给定首帧开始，保持运动方向连续，最后一秒稳定抵达指定尾帧。'}[mode]
    prompt=prefix+text(d,'prompt')
    args=['animate' if keys else 'text-video','--duration',str(seconds),'--resolution',resolution]
    for k,v in frames.items():
        require(not v.startswith('-'),'请检查素材路径')
        args.extend(['--'+k,v])
    return dict(mode=mode,prompt=prompt,preview_args=args+['--prompt-file','prompt.txt','--state','preview.json','--dry-run'],
                generation_tasks=0,note='在新的工作目录保存 prompt.txt，与素材一起交给 studio.py 预检。样片与正式生成分别确认。')


if __name__ == "__main__":
    main()
