"""Kling 4.5 Preview prompt-only assembly and scoped revisions. No network."""
import argparse
import copy
import hashlib
import json
import math
import re
import sys
from decimal import Decimal
from pathlib import Path

MODEL = 'kling-v4-5-preview'
GUIDE = Path(__file__).resolve().parents[1] / 'references' / 'kling-v4-5-preview-prompt.md'
REVIEW_KEYS = ('requirements_preserved', 'action_process_visible', 'roles_and_props_clear',
               'frame_continuation_checked', 'shots_and_camera_checked', 'speech_and_text_checked',
               'sound_checked', 'no_unrequested_additions')
SOUND = {'unspecified': '', 'silent': '全片静音。',
         'onsite_only': '无背景音乐，只保留指定现场声。',
         'dialogue_no_subtitles': '保留对白，不加对白字幕。'}


class Clarification(ValueError):
    pass


def number(value, name):
    if type(value) not in (int, float) or not math.isfinite(value):
        raise Clarification(name + '须为有限数')
    return value


def text(value, name, optional=False):
    if not isinstance(value, str) or not value.strip():
        if optional and value in (None, ''):
            return ''
        raise Clarification('缺少' + name)
    value = value.strip()
    if '```' in value or re.search(r'<<<(?:image|audio|video)', value, re.I):
        raise Clarification('提示词不得混入代码围栏或旧素材占位语法')
    if re.search(r'(?m)^\s*(?:分析|评分|参数清单|修改说明|review_id|generation_tasks)\s*[:：]', value):
        raise Clarification('提示词正文不得混入分析、评分、参数或修改说明')
    return value


def validate(spec):
    if not isinstance(spec, dict) or spec.get('model') != MODEL:
        raise Clarification('仅适用于kling-v4-5-preview提示词；请确认目标模型')
    task = spec.get('task')
    if task not in ('text-to-video', 'image-to-video') or any(spec.get(k) for k in ('last_frame', 'reference_images', 'reference_videos', 'editing', 'extension')):
        raise Clarification('首尾帧、多素材参考、编辑或延长不在附件范围；保留原需求，不能擅自转换')
    text(spec.get('request'), '本次创作需求')
    if spec.get('questions'):
        raise Clarification('；'.join(str(q) for q in spec['questions']))
    composition = spec.get('composition', 'continuous')
    if composition not in ('continuous', 'multi'):
        raise Clarification('请明确连续动作或多镜脚本')
    shots = spec.get('shots')
    if not isinstance(shots, list) or not shots or any(not isinstance(s, dict) for s in shots):
        raise Clarification('需要非空镜头正文')
    if spec.get('one_take') and composition != 'continuous':
        raise Clarification('一镜到底不能编成多镜；确认连续运镜还是切镜')
    if composition == 'continuous' and len(shots) != 1:
        raise Clarification('一镜到底不能拆镜；确认连续运镜还是切镜')
    if spec.get('shot_count') is not None and (type(spec['shot_count']) is not int or spec['shot_count'] != len(shots)):
        raise Clarification('指定镜数与脚本不一致')
    duration = spec.get('duration')
    if duration is not None and number(duration, '时长') <= 0:
        raise Clarification('已指定时长须为正数；不依据示例推断模型上限')
    if composition == 'continuous' and any(k in shots[0] for k in ('start', 'end')):
        raise Clarification('连续动作用自然段，时长由顶层保留；不制造切镜时间段')
    timed = [any(k in s for k in ('start', 'end')) for s in shots]
    if any(timed) and (not all(timed) or duration is None):
        raise Clarification('逐镜配时须有总时长且各镜都明确起止；先确认，不猜测秒数')
    previous = 0
    labels = []
    for i, shot in enumerate(shots, 1):
        body = text(shot.get('body'), '镜头正文')
        label = shot.get('label', f'镜头{i}')
        text(label, '镜号')
        labels.append(label)
        if composition == 'continuous' and re.search(r'切至|切到|切换至|cut to|镜头[二三四五六七八九]', body, re.I):
            raise Clarification('一镜到底与切镜指令冲突；确认连续推近还是切镜')
        if any(timed):
            begin, end = number(shot.get('start'), '镜头起点'), number(shot.get('end'), '镜头终点')
            if abs(begin - previous) > 1e-6 or end <= begin:
                raise Clarification('镜头时间须从0连续衔接且不重叠')
            previous = end
    if len(set(labels)) != len(labels):
        raise Clarification('镜号重复，无法定向返修')
    if any(timed) and abs(previous - duration) > 1e-6:
        raise Clarification('末镜必须结束于指定总时长')
    if task == 'image-to-video':
        first = spec.get('first_frame')
        if not isinstance(first, dict) or first.get('role') != 'first_frame':
            raise Clarification('请确认单张图片是首帧，不是仅供参考')
        if not first.get('observed'):
            raise Clarification('首帧不可读且缺少必要画面描述；不猜测人物姿态或被遮挡细节')
        text(first['observed'], '首帧已知姿态与持物描述')
        if first.get('count', 1) != 1:
            raise Clarification('该提示词分支仅覆盖单首帧')
    elif spec.get('first_frame'):
        raise Clarification('已指定首帧，应确认图生视频，不静默当作文生')
    sound = spec.get('sound', {'mode': 'unspecified'})
    if not isinstance(sound, dict) or sound.get('mode', 'unspecified') not in (*SOUND, 'custom'):
        raise Clarification('请明确声音意图，不把无配乐等同静音')
    if sound.get('mode') == 'custom':
        text(sound.get('body'), '声音要求')
    if sound.get('mode') == 'onsite_only' and not sound.get('onsite'):
        raise Clarification('仅现场声须明确需保留的现场声')
    literals = spec.get('required_literals', [])
    if not isinstance(literals, list) or any(not isinstance(x, str) or not x for x in literals):
        raise Clarification('原话与文字保留项须为文本列表')
    review = spec.get('semantic_review')
    if not isinstance(review, dict) or any(review.get(k) is not True for k in REVIEW_KEYS):
        raise Clarification('创作语义检查未完成：须逐项核对，不由程序假称已看图／看成片')
    return spec


def seconds(value):
    number(value, '时间')
    result = format(Decimal(str(value)), 'f')
    return result.rstrip('0').rstrip('.') if '.' in result else result


def assemble(spec):
    validate(spec)
    paragraphs = []
    if spec.get('duration') is not None:
        value = seconds(spec['duration'])
        if spec.get('composition', 'continuous') == 'multi':
            paragraphs.append(value + f' 秒，共 {len(spec["shots"])} 镜。')
        elif spec.get('one_take'):
            paragraphs.append(value + ' 秒，一镜到底。')
        else:
            paragraphs.append(value + ' 秒。')
    elif spec.get('composition', 'continuous') == 'continuous' and spec.get('one_take'):
        paragraphs.append('一镜到底。')
    for key in ('brief', 'characters', 'music'):
        value = text(spec.get(key), key, True)
        if value:
            paragraphs.append(value)
    for index, shot in enumerate(spec['shots'], 1):
        body = text(shot['body'], '镜头正文')
        if spec.get('composition', 'continuous') == 'multi':
            label = shot.get('label', f'镜头{index}')
            timing = f'（{seconds(shot["start"])}–{seconds(shot["end"])} 秒）' if 'start' in shot else ''
            body = label + timing + '：' + body
        paragraphs.append(body)
    sound = spec.get('sound', {})
    mode = sound.get('mode', 'unspecified')
    clause = sound.get('body') if mode == 'custom' else SOUND.get(mode, '')
    if mode == 'onsite_only':
        clause = '无背景音乐，只保留' + text(sound['onsite'], '现场声') + '。'
    if clause:
        paragraphs.append(text(clause, '声音正文'))
    prompt = '\n\n'.join(paragraphs)
    for literal in spec.get('required_literals', []):
        if literal not in prompt:
            raise Clarification('指定台词／唱词／文字被删改：' + literal)
    if mode == 'onsite_only' and spec.get('music'):
        raise Clarification('仅现场声与指定配乐冲突，请确认要保留哪项')
    if mode == 'silent' and (spec.get('music') or any(re.search(r'说[：:]|说[“"]|唱[“"]|旁白[：:]|保留.*声', s['body']) for s in spec['shots'])):
        raise Clarification('全片静音与指定音乐／对白／现场声冲突，请合并确认')
    # Runtime does not claim semantic entailment. Every creative judgment above
    # is explicitly recorded as Agent review, not automatic perception.
    report = {'model': MODEL, 'task': spec['task'], 'generation_tasks': 0,
              'guide_sha256': hashlib.sha256(GUIDE.read_bytes()).hexdigest(),
              'prompt_sha256': hashlib.sha256(prompt.encode()).hexdigest(), 'semantic_review': spec['semantic_review'],
              'verified': ['scope', 'shot_count', 'time_continuity', 'required_literals', 'body_only'],
              'not_proven': ['model_generation_quality', 'pixel_preservation', 'exact_lip_sync', 'frame_exact_model_cuts'],
              'notes': ['时间与动作同步为创作目标；严格卡点需后期校准', '仅提示词，不代表已接入4.5生成接口']}
    return prompt, report


def rewrite(base, target, replacement):
    validate(base)
    if not isinstance(replacement, dict) or not replacement.get('body'):
        raise Clarification('只提供本次目标镜头的替换正文')
    result = copy.deepcopy(base)
    index = next((i for i, s in enumerate(result['shots']) if s.get('label', f'镜头{i+1}') == target), None)
    if index is None:
        raise Clarification('目标镜号不存在，不改其他镜头')
    original = result['shots'][index]
    for k in ('label', 'start', 'end'):
        expected = original.get(k, target) if k == 'label' else original.get(k)
        if k in replacement and replacement[k] != expected:
            raise Clarification('局部润色不得擅改原镜号与时间')
    result['shots'][index]['body'] = text(replacement['body'], '替换正文')
    if not replacement.get('semantic_review'):
        raise Clarification('替换正文须重新核对语义，不沿用原稿的审阅状态')
    result['semantic_review'] = replacement['semantic_review']
    prompt, report = assemble(result)
    shot = result['shots'][index]
    local = shot['body']
    if result.get('composition', 'continuous') == 'multi' or shot.get('label'):
        local = shot.get('label', target) + (f'（{seconds(shot["start"])}–{seconds(shot["end"])} 秒）' if 'start' in shot else '') + '：' + local
    report['full_prompt_sha256'] = report['prompt_sha256']
    report['prompt_sha256'] = hashlib.sha256(local.encode()).hexdigest()
    report['changed_shot'] = target
    report['unchanged_shots_verified'] = all(a == b for i, (a,b) in enumerate(zip(base['shots'], result['shots'])) if i != index)
    return local, result, report


def save_output(path, body, report):
    path = Path(path).resolve()
    sidecar = Path(str(path) + '.prompt45.json')
    if path.exists() or sidecar.exists():
        raise FileExistsError('提示词或审阅记录已存在，使用新版本名')
    path.parent.mkdir(parents=True, exist_ok=True)
    with sidecar.open('x', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    with path.open('x', encoding='utf-8') as f:
        f.write(body)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    cmd = p.add_subparsers(dest='action', required=True)
    for name in ('compose', 'check', 'rewrite'):
        sub = cmd.add_parser(name); sub.add_argument('--spec', required=True)
        if name != 'check':
            sub.add_argument('--output')
        if name == 'rewrite':
            sub.add_argument('--shot', required=True); sub.add_argument('--replacement', required=True)
    args = p.parse_args()
    spec = json.loads(Path(args.spec).read_text(encoding='utf-8-sig'))
    if args.action == 'rewrite':
        body, _, report = rewrite(spec, args.shot, json.loads(Path(args.replacement).read_text(encoding='utf-8-sig')))
    else:
        body, report = assemble(spec)
    if args.action == 'check':
        print(json.dumps(report, ensure_ascii=False))
    else:
        if args.output:
            save_output(args.output, body, report)
        print(body)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
