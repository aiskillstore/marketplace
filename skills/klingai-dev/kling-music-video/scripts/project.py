"""Versioned MV manifests, sample gates, timeline planning and local revision."""
import copy
import json
import math
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
import jobs
import media
import music
import creative

STYLE_FILE = Path(__file__).resolve().parents[1] / 'references' / 'styles.json'


def load(root):
    root = Path(root).resolve()
    return root, json.loads((root / 'project.json').read_text(encoding='utf-8'))


def save(root, project):
    jobs.save(root / 'project.json', project)


def init(root, audio=None, duration=None, fps='30', width=1280, height=720, style='C', rights=False, custom=None, budget=None, currency='CNY', brief=None):
    root = Path(root).resolve()
    if (root / 'project.json').exists():
        raise FileExistsError('已有项目不覆盖')
    if not rights:
        raise ValueError('先确认原曲、人物和素材的使用授权')
    recipes = json.loads(STYLE_FILE.read_text())
    if style not in recipes or style == 'E' and not custom:
        raise ValueError('自定义风格需提供真实描述')
    selection = creative.selected(json.loads(Path(brief).read_text(encoding='utf-8-sig')), bool(audio)) if brief else None
    if selection:
        style = 'E'
        custom = selection['direction']
    rate = Fraction(str(fps))
    if not 24 <= rate <= 60 or min(width, height) < 240 or width % 2 or height % 2:
        raise ValueError('输出帧率须为24–60；宽高为至少240的偶数')
    if budget is not None and (not math.isfinite(budget) or budget < 0):
        raise ValueError('预算须为非负有限值')
    audio_info = None
    if audio:
        audio_info, samples = music.audio_samples(audio)
        audio_info['duration'] = len(samples) / 22050
        audio_info['audio_duration'] = audio_info['duration']
    if audio_info and not audio_info['has_audio']:
        raise ValueError('原曲没有音轨')
    total = audio_info['duration'] if audio_info else duration
    if total is None or not math.isfinite(total) or not 0 < total <= 1800:
        raise ValueError('无音乐项目须明确时长；最长30分钟')
    root.mkdir(parents=True, exist_ok=True)
    row = {'schema': 2, 'skill': 'kling-music-video', 'version': '2.2.0', 'rights_confirmed': True,
           'spec': {'width': width, 'height': height, 'fps': str(rate), 'duration': total, 'fit': 'contain',
                    'audio_policy': 'authorized_original' if audio else 'silent'},
           'creative_brief': selection, 'creative_brief_sha256': creative.identity(selection),
           'workflow': 'content_style_lyrics' if selection else 'legacy_style_recipe',
           'audio': audio_info, 'style': style, 'custom_style': custom, 'lip_sync': 'not_supported',
           'analysis': None, 'timeline': None, 'timeline_version': 0, 'sample_approved': None,
           'renders': [], 'assets': {}, 'jobs': {}, 'events': [],
           'budget': {'limit': budget, 'currency': currency, 'reservations': {}, 'actual': '0', 'unknown_jobs': []}}
    media.save_new(root / 'project.json', row)
    return row


def analyze(root, lyrics=None, manual=None):
    root, row = load(root)
    if not row['audio']:
        raise ValueError('无音乐路线不分析BPM')
    result = music.analyze(row['audio']['file'], lyrics, manual)
    if media.sha(row['audio']['file']) != row['audio']['sha256']:
        raise ValueError('原曲已变化，请新建项目')
    index = len(list(root.glob('analysis-v*.json'))) + 1
    path = root / f'analysis-v{index:04d}.json'
    media.save_new(path, result)
    row['analysis'] = str(path)
    row['sample_approved'] = None
    row['events'].append({'event': 'analysis', 'version': index, 'sha256': media.sha(path)})
    save(root, row)
    return result


def timeline(root):
    root, row = load(root)
    if not row['timeline']:
        raise ValueError('先生成分镜时间线')
    return root, row, json.loads(Path(row['timeline']).read_text())


def plan(root, full=False, sample_seconds=6, style_map=None, lyrics=False, single_shot=False, shots_file=None):
    root, row = load(root)
    if not math.isfinite(sample_seconds) or not 0 < sample_seconds <= 6:
        raise ValueError('样片范围须为0–6秒，不能绕过先样片门禁')
    brief = row.get('creative_brief')
    if brief:
        brief = creative.selected(brief, bool(row['audio']))
        row['creative_brief'] = brief
        row['creative_brief_sha256'] = creative.identity(brief)
        row['style'] = 'E'
        row['custom_style'] = brief['direction']
        if brief['lyric_mode'] == 'none' and lyrics:
            raise ValueError('简报已选不加歌词；不可由plan擅自加歌词，先确认新项目版本')
        if brief['lyric_mode'] == 'line':
            lyrics = True
    if full and row['spec']['duration'] > sample_seconds:
        approved = row['sample_approved']
        if not approved or approved.get('style') != row['style'] or not Path(approved.get('timeline_file', '')).is_file():
            raise ValueError('先渲染并人工通过单风格样片，再扩展全片')
        if approved.get('creative_brief_sha256') != creative.identity(brief):
            raise ValueError('内容／视觉／歌词简报已变，重新验收样片')
        if media.sha(approved['timeline_file']) != approved['timeline_sha256'] or media.sha(approved['file']) != approved['sha256']:
            raise ValueError('批准的样片快照已变化，重新验收')
    if not full:
        row['sample_approved'] = None
    analysis = json.loads(Path(row['analysis']).read_text()) if row['analysis'] else None
    if row['audio'] and not analysis:
        raise ValueError('有原曲先完成真实音乐分析')
    if lyrics and (not analysis or not analysis['lyrics'] or not all(x['confirmed'] for x in analysis['lyrics'])):
        raise ValueError('歌词须先与实际音轨校正并确认')
    rate = Fraction(row['spec']['fps'])
    duration = row['spec']['duration'] if full else min(sample_seconds, row['spec']['duration'])
    end_frame = math.ceil(duration * float(rate)) if full and row['audio'] else round(duration * float(rate))
    if end_frame <= 0:
        raise ValueError('目标时长不足一帧')
    beats = analysis['beats'] if analysis and analysis['beats_confirmed'] else []
    cuts, cut_beats = [0], {}
    while cuts[-1] / float(rate) + 4.5 < duration:
        current = cuts[-1] / float(rate)
        options = [t for t in beats if current + 2 <= t <= min(current + 4.5, duration - 1)]
        selected = min(options, key=lambda t: abs(t - current - 3)) if options else current + 3
        frame = round(selected * float(rate))
        if frame <= cuts[-1] or frame >= end_frame:
            break
        cuts.append(frame)
        if options:
            cut_beats[frame] = selected
    cuts.append(end_frame)
    recipes = json.loads(STYLE_FILE.read_text())
    mapping = json.loads(Path(style_map).read_text()) if style_map else []
    if mapping and not full:
        raise ValueError('样片先单风格；混合仅在全片扩展时开放')
    for item in mapping:
        if item['style'] not in recipes or not 0 <= item['start'] < item['end'] <= row['spec']['duration']:
            raise ValueError('风格区间不合法')
    ordered = sorted(mapping, key=lambda x: x['start'])
    if any(a['end'] > b['start'] for a, b in zip(ordered, ordered[1:])):
        raise ValueError('风格区间不可重叠')
    for item in mapping:
        for value in (item['start'], item['end']):
            if 0 < value < duration:
                cuts.append(round(value * float(rate)))
    cuts = sorted(set(cuts))
    explicit = None
    if single_shot and mapping:
        raise ValueError('一镜到底不能在时间线内切换风格；确认连续视觉变化或改为多镜')
    if shots_file:
        explicit = json.loads(Path(shots_file).read_text(encoding='utf-8-sig'))
        if not isinstance(explicit, list) or not explicit or any(not isinstance(s, dict) for s in explicit):
            raise ValueError('明确分镜须为非空对象列表')
        if single_shot and len(explicit) != 1:
            raise ValueError('一镜到底与明确多镜冲突，先确认再规划')
        cursor = 0.0
        for s in explicit:
            a, b = s.get('start'), s.get('end')
            if any(type(x) not in (int,float) or not math.isfinite(x) for x in (a,b)) or abs(a-cursor)>1e-6 or b<=a:
                raise ValueError('明确分镜须从0连续衔接，无空洞或重叠')
            if not isinstance(s.get('prompt'), str) or not s['prompt'].strip():
                raise ValueError('明确分镜须提供真实镜头正文，不用风格占位句替代')
            if s.get('style', row['style']) not in recipes:
                raise ValueError('明确分镜风格无效')
            cursor = b
        if abs(cursor - duration) > 1e-6:
            raise ValueError('明确分镜时长须匹配本次范围；不能截断完整脚本迁就样片')
        cuts = [round(s['start'] * float(rate)) for s in explicit] + [end_frame]
        if len(set(cuts)) != len(cuts):
            raise ValueError('镜头短于一输出帧，须确认时间分配')
        if mapping:
            raise ValueError('明确分镜已有风格，不再自动插入风格切点')
    elif single_shot:
        cuts = [0, end_frame]
        cut_beats = {}
    if not full and explicit:
        sample_styles = {s.get('style', row['style']) for s in explicit}
        if len(sample_styles) != 1:
            raise ValueError('样片须单一视觉风格，明确脚本不能绕过门禁')
    old = json.loads(Path(row['timeline']).read_text()) if row['timeline'] else {'shots': []}
    shots = []
    for i, (begin, end) in enumerate(zip(cuts, cuts[1:]), 1):
        selected_style = row['style']
        for interval in mapping:
            if interval['start'] <= begin / float(rate) < interval['end']:
                selected_style = interval['style']
        authored = explicit[i-1] if explicit else None
        if authored:
            selected_style = authored.get('style', row['style'])
        content = creative.shot_content(brief, authored)
        if brief and selected_style != 'E':
            raise ValueError('新版内容／视觉简报不叠加旧风格ID；需变更风格先确认简报')
        reused = next((s for s in old['shots'] if s['start_frame'] == begin and s['end_frame'] == end and s['style'] == selected_style
                       and (not authored or s.get('prompt') == authored['prompt'])
                       and s.get('content_type') == content and s.get('creative_brief_sha256') == creative.identity(brief)), None)
        shot = {'id': f'S{i:03d}', 'start_frame': begin, 'end_frame': end, 'style': selected_style,
                'content_type': content, 'visual_style': brief['visual_style'] if brief else None,
                'lyric_mode': brief['lyric_mode'] if brief else 'line' if lyrics else 'none',
                'creative_brief_sha256': creative.identity(brief),
                'recipe': recipes[selected_style], 'custom_style': row['custom_style'] if selected_style == 'E' else None,
                'cut_beat': cut_beats.get(begin), 'asset': None, 'source_in': 0,
                'visual_qc': 'needs_review', 'character_qc': None,
                'prompt': authored['prompt'] if authored else '',
                'prompt_state': 'authored' if authored else 'needs_authoring',
                'creative_direction': (creative.CONTENT[content]['direction'] + ('；' + brief['visual_direction'] if brief['visual_style'] != 'unspecified' else '')) if brief else recipes[selected_style]['visual']}
        if reused:
            for key in ('asset', 'source_in', 'visual_qc', 'character_qc'):
                shot[key] = copy.deepcopy(reused.get(key))
        shots.append(shot)
    row['timeline_version'] += 1
    data = {'version': row['timeline_version'], 'scope': 'full' if full else 'sample', 'fps': str(rate),
            'total_frames': end_frame, 'duration': end_frame / float(rate), 'shots': shots,
            'lyrics': [x for x in analysis['lyrics'] if x['start'] < duration] if lyrics else [],
            'lyrics_style': 'flat_fade' if lyrics else None, 'analysis_sha256': media.sha(row['analysis']) if analysis else None,
            'spec': row['spec'], 'audio': row['audio'], 'creative_brief': brief,
            'creative_brief_sha256': creative.identity(brief),
            'composition': 'continuous' if single_shot else 'explicit' if explicit else 'montage_draft',
            'cuts_authority': 'user_script' if explicit else 'one_take' if single_shot else 'draft_requires_confirmation',
            'continuity': 'manual_review_required', 'generation_tasks': 0}
    path = root / f'timeline-v{data["version"]:04d}.json'
    media.save_new(path, data)
    row['timeline'] = str(path)
    row['events'].append({'event': 'plan', 'version': data['version'], 'scope': data['scope']})
    save(root, row)
    return data


def commit_timeline(root, row, data, event):
    if data['scope'] == 'sample':
        row['sample_approved'] = None
    row['timeline_version'] += 1
    data['version'] = row['timeline_version']
    path = root / f'timeline-v{data["version"]:04d}.json'
    media.save_new(path, data)
    row['timeline'] = str(path)
    row['events'].append(event)
    save(root, row)
    return data


def attach(root, shot_id, file=None, state=None, source_in=0, visual=False, character_check=None):
    root, row, data = timeline(root)
    shot = next((s for s in data['shots'] if s['id'] == shot_id), None)
    if not shot:
        raise ValueError('镜头ID不存在')
    job = json.loads(Path(state).read_text()) if state else None
    if job:
        if job.get('delivery_status') != 'local_saved' or job.get('status') != 'succeeded':
            raise ValueError('生成任务须已成功下载，不能把远端成功当成文件')
        file = job['file']
        if job.get('file_sha256') != media.sha(file):
            raise ValueError('生成文件与原回执不一致')
    if not file or source_in < 0 or not math.isfinite(source_in):
        raise ValueError('需要真实素材及非负入点')
    path = Path(file).resolve()
    info = media.image_info(path) if path.suffix.lower() in ('.png', '.jpg', '.jpeg') else media.probe(path)
    rate = float(Fraction(data['fps']))
    seconds = (shot['end_frame'] - shot['start_frame']) / rate
    if info.get('kind') != 'image' and (not info['has_video'] or source_in + seconds > info.get('video_duration', 0) + 0.01):
        raise ValueError('镜头素材不足，不能静默变速/循环/补黑')
    if info.get('kind') == 'image' and source_in:
        raise ValueError('静态图片入点只能为0')
    check = json.loads(Path(character_check).read_text()) if character_check else None
    if check and (not isinstance(check, dict) or not all(check.get(k) is True for k in ('identity', 'wardrobe', 'props', 'count'))):
        raise ValueError('人物连续性清单尚未全部通过')
    shot.update(asset=info, source_in=source_in, visual_qc='user_approved' if visual else 'needs_review', character_qc=check)
    row['assets'][info['sha256']] = info
    if job:
        register_job(row, job, state)
    return commit_timeline(root, row, data, {'event': 'attach', 'shot': shot_id, 'sha256': info['sha256']})


def revise(root, shot_id, file=None):
    root, row, data = timeline(root)
    shot = next((s for s in data['shots'] if s['id'] == shot_id), None)
    if not shot:
        raise ValueError('镜头ID不存在')
    shot.update(asset=None, visual_qc='needs_review', character_qc=None)
    row['sample_approved'] = None if data['scope'] == 'sample' else row['sample_approved']
    commit_timeline(root, row, data, {'event': 'revise_only', 'shot': shot_id})
    return attach(root, shot_id, file=file) if file else data


def register_job(row, job, state):
    identifier = str(job.get('region')) + ':' + str(job.get('task_id'))
    if not job.get('task_id'):
        raise ValueError('缺少真实任务号')
    record = {k: job.get(k) for k in ('region', 'task_id', 'status', 'route', 'prompt', 'settings', 'usage', 'billing', 'file_sha256')}
    record['state'] = str(Path(state).resolve())
    row['jobs'][identifier] = record
    row['budget']['reservations'].pop(str(Path(state).resolve()), None)
    total, unknown = Decimal('0'), []
    for key, item in row['jobs'].items():
        bills = item.get('billing') or []
        if not bills:
            unknown.append(key)
        for bill in bills:
            if bill.get('charge_type') != 'cash':
                unknown.append(key)
                continue
            if bill.get('currency') != row['budget']['currency']:
                unknown.append(key)
                continue
            value = Decimal(str(bill.get('amount')))
            if not value.is_finite() or value < 0:
                raise ValueError('实际账单金额异常')
            total += value
    row['budget'].update(actual=str(total), unknown_jobs=sorted(set(unknown)))


def guard_generation(args, reserve=False):
    root, row, data = timeline(args.project)
    if not args.shot_id or not any(s['id'] == args.shot_id for s in data['shots']):
        raise ValueError('项目生成须绑定当前时间线中的镜头ID')
    state = str(Path(args.state).resolve())
    with jobs.state_lock(root / 'project.json'):
        root, row = load(root)
        data = json.loads(Path(row['timeline']).read_text())
        if not any(s['id'] == args.shot_id for s in data['shots']):
            raise ValueError('当前时间线已变化，重新选择镜头')
        budget = row['budget']
        estimate = getattr(args, 'estimated_cost', None)
        if estimate is not None and (not math.isfinite(estimate) or estimate < 0):
            raise ValueError('项目估价异常')
        if budget['limit'] is not None:
            if budget['unknown_jobs'] or estimate is None or args.currency != budget['currency']:
                raise ValueError('存在未对账费用、缺估价或币种不一致，暂停项目新增生成')
            reserved = sum(Decimal(str(v['estimate'])) for k, v in budget['reservations'].items() if k != state)
            if Decimal(budget['actual']) + reserved + Decimal(str(estimate)) > Decimal(str(budget['limit'])):
                raise ValueError('项目剩余预算不足，停止新增生成')
        if reserve:
            if Path(state).exists():
                raise FileExistsError('原任务已存在，只续查不重提')
            budget['reservations'][state] = {'estimate': estimate, 'shot': args.shot_id, 'status': 'reserved_until_reconciled'}
            row['events'].append({'event': 'reserve_generation', 'shot': args.shot_id, 'state': state})
            save(root, row)
    return {'project_limit': budget['limit'], 'actual': budget['actual'], 'unknown_jobs': budget['unknown_jobs'],
            'timeline_version': data['version'], 'timeline_sha256': media.sha(row['timeline'])}


def approve_sample(root, visual=False):
    root, row, data = timeline(root)
    creative.validate_timeline(row, data)
    if not visual or data['scope'] != 'sample':
        raise ValueError('需用户明确通过单风格样片视觉验收')
    if len({s['style'] for s in data['shots']}) != 1:
        raise ValueError('实际样片包含多个视觉风格，不能按单风格通过')
    if data.get('creative_brief_sha256') != creative.identity(row.get('creative_brief')):
        raise ValueError('制作简报与样片不一致')
    render = next((r for r in reversed(row['renders']) if r['timeline_version'] == data['version']), None)
    if not render or render['technical_qc'] != 'passed' or media.sha(render['file']) != render['sha256']:
        raise ValueError('当前样片须实际渲染并通过技术验收')
    row['sample_approved'] = {'timeline_version': data['version'], 'sha256': render['sha256'],
                              'visual': 'user_approved', 'style': row['style'], 'analysis': data['analysis_sha256'],
                              'creative_brief_sha256': creative.identity(row.get('creative_brief')),
                              'timeline_file': row['timeline'], 'timeline_sha256': media.sha(row['timeline']), 'file': render['file']}
    row['events'].append({'event': 'sample_user_approved', 'sha256': render['sha256']})
    save(root, row)
    return row['sample_approved']


def storyboard(root, output):
    _, row, data = timeline(root)
    lines = ['# MV分镜与剪辑交接', '']
    if row.get('creative_brief'):
        b = row['creative_brief']
        lines += [f'内容：{b["content_name"]}；视觉：{b["visual_name"]}；歌词：{b["lyric_name"]}',
                  '穿插类型：' + '、'.join(creative.CONTENT[k]['name'] for k in b['supporting_content']), '']
    lines += ['|镜头|起止帧|内容|视觉|状态|镜头要求|', '|---|---|---|---|---|---|']
    for s in data['shots']:
        lines.append(f'|{s["id"]}|{s["start_frame"]}–{s["end_frame"]}|{creative.CONTENT.get(s.get("content_type"), {}).get("name", "旧版预设")}|{s.get("visual_style") or s["style"]}|{s["visual_qc"]}|{s["prompt"] or "待编写正文"}|')
    lines += ['', 'A/B仅非口型表演感；C/D的准确文字需已确认后期文字层，非生成字效保证。',
              '时间线包含的切点才做卡点验收；人物一致性为人工清单，不冒称自动识别。',
              f'预算状态：{json.dumps(row["budget"], ensure_ascii=False)}']
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    with Path(output).open('x', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    return {'file': str(Path(output).resolve()), 'generation_tasks': 0}


def handoff(root, output):
    import zipfile
    root, row, data = timeline(root)
    if Path(output).exists():
        raise FileExistsError('交接包不覆盖旧版本')
    files, names = {}, {}
    analysis = json.loads(Path(row['analysis']).read_text()) if row['analysis'] else None
    for record in row['renders']:
        if record.get('qc_file'):
            path = Path(record['qc_file'])
            name = 'qc/' + path.name
            files[name] = path
            names[str(path)] = name
    if analysis:
        for key in ('lyrics_source', 'manual_source'):
            if analysis.get(key) and Path(analysis[key]).is_file():
                path = Path(analysis[key])
                expected = analysis.get('lyrics_sha256' if key == 'lyrics_source' else 'manual_sha256')
                if expected and media.sha(path) != expected:
                    raise ValueError('时间码原件已变化，不能打包错误版本')
                name = 'timecode-inputs/' + media.sha(path)[:12] + '-' + path.name
                files[name] = path
                names[str(path)] = name
    for path in root.glob('timeline-v*.json'):
        if str(path) != row['timeline']:
            name = 'timelines/' + path.name
            files[name] = path
            names[str(path)] = name
    names[row['timeline']] = 'timeline.json'
    if row['analysis']:
        names[row['analysis']] = 'music-timecodes.json'
    for item in [row.get('audio'), *row['assets'].values(), *row['renders']]:
        if not item or not item.get('file'):
            continue
        path = Path(item['file'])
        actual = media.sha(path)
        expected = item.get('sha256') or item.get('file_sha256')
        if expected and expected != actual:
            raise ValueError('交接资产已变化')
        name = ('renders/' if item in row['renders'] else 'assets/') + actual[:16] + path.suffix.lower()
        files[name] = path
        names[str(path)] = name
    def portable(value):
        if isinstance(value, str):
            return names.get(value, value)
        if isinstance(value, list):
            return [portable(v) for v in value]
        if isinstance(value, dict):
            return {k: portable(v) for k, v in value.items() if k not in ('credential_sha256', 'credential', 'state')}
        return value
    manifest = {'format': 'mv-handoff-v2', 'project': portable(row), 'timeline': portable(data),
                'note': '供剪辑交接；不包含凭证，不自动恢复在线任务。精确歌词和人物口型仅按已验收能力声明。'}
    Path(output).parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, 'x', zipfile.ZIP_DEFLATED) as z:
        for name, path in files.items():
            if name.startswith(('qc/', 'timelines/')):
                z.writestr(name, json.dumps(portable(json.loads(path.read_text())), ensure_ascii=False, indent=2))
            else:
                z.write(path, name)
        z.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2))
        z.writestr('timeline.json', json.dumps(portable(data), ensure_ascii=False, indent=2))
        z.writestr('project.json', json.dumps(portable(row), ensure_ascii=False, indent=2))
        if analysis:
            z.writestr('music-timecodes.json', json.dumps(portable(analysis), ensure_ascii=False, indent=2))
    return {'file': str(Path(output).resolve()), 'assets': len(files), 'sha256': media.sha(output), 'generation_tasks': 0}


def reconcile(root, state):
    root, row = load(root)
    receipt = json.loads(Path(state).read_text())
    if receipt.get('project') and Path(receipt['project']).resolve() != root:
        raise ValueError('任务不属于当前项目')
    register_job(row, receipt, state)
    row['events'].append({'event': 'reconcile_receipt', 'task_id': receipt['task_id'], 'status': receipt['status']})
    save(root, row)
    return row['budget']


# Hold the entire read-modify-write transaction. Nested calls in the same thread
# reuse the lock; other threads/processes fail safely rather than lose updates.
import functools
import threading
_transaction_state = threading.local()

def transaction(fn):
    @functools.wraps(fn)
    def wrapped(root, *args, **kwargs):
        key = str(Path(root).resolve())
        held = getattr(_transaction_state, 'held', set())
        if key in held:
            return fn(root, *args, **kwargs)
        with jobs.state_lock(Path(key) / 'project.json'):
            _transaction_state.held = held | {key}
            try:
                return fn(root, *args, **kwargs)
            finally:
                _transaction_state.held = held
    return wrapped

for _name in ('analyze', 'plan', 'attach', 'revise', 'approve_sample', 'reconcile', 'handoff', 'storyboard'):
    globals()[_name] = transaction(globals()[_name])
