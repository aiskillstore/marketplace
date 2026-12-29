"""Approved local timeline render, exact frame cuts, audio policy and measured QC."""
import json
import os
import re
import secrets
import shutil
import tempfile
from fractions import Fraction
from pathlib import Path
import jobs
import media
import project
import review


def ass_time(t):
    n = round(max(0, t) * 100)
    return f'{n // 360000}:{n // 6000 % 60:02d}:{n // 100 % 60:02d}.{n % 100:02d}'


def ass_text(text):
    return text.replace('\\', '\\\\').replace('{', '\\{').replace('}', '\\}').replace('\n', '\\N')


def font_coverage(font, text):
    try:
        from fontTools.ttLib import TTFont
    except ImportError as exc:
        raise ValueError('歌词包装需要fonttools检查字体覆盖，不能把缺字当准确文字') from exc
    with TTFont(str(font), fontNumber=0) as f:
        covered = set((f.getBestCmap() or {}).keys())
    missing = sorted({c for c in text if not c.isspace() and ord(c) not in covered})
    if missing:
        raise ValueError('字体缺少字符：' + ''.join(missing[:20]))


def make_ass(data, path, font):
    from PIL import ImageFont
    family = ImageFont.truetype(str(font), 36).getname()[0]
    if ',' in family or '\n' in family:
        raise ValueError('字体家族名异常')
    w, h = data['spec']['width'], data['spec']['height']
    size = max(18, round(h * 0.06))
    body = f'[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\nWrapStyle: 0\n[V4+ Styles]\n'
    body += 'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n'
    body += f'Style: Default,{family},{size},&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,2,0,2,{round(w*.07)},{round(w*.07)},{round(h*.08)},1\n'
    body += '[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n'
    for line in data['lyrics']:
        if not line.get('confirmed'):
            raise ValueError('歌词未确认')
        body += f'Dialogue: 0,{ass_time(line["start"])},{ass_time(min(line["end"], data["duration"]))},Default,,0,0,0,,{{\\fad(100,100)}}{ass_text(line["text"])}\n'
    path.write_text(body, encoding='utf-8-sig')


def inspect(root, output, font=None):
    root, row, data = project.timeline(root)
    out = Path(output).resolve()
    if out.suffix.lower() != '.mp4' or out.exists():
        raise FileExistsError('输出须为新的MP4文件，旧成品不覆盖')
    if row['analysis'] and media.sha(row['analysis']) != data['analysis_sha256']:
        raise ValueError('音乐分析版本已变化，先更新分镜')
    project.creative.validate_timeline(row, data)
    if data.get('creative_brief_sha256') != project.creative.identity(row.get('creative_brief')):
        raise ValueError('制作简报已变化，先更新分镜和样片')
    rate = float(Fraction(data['fps']))
    end = 0
    for shot in data['shots']:
        if shot['start_frame'] != end or shot['end_frame'] <= end or not shot.get('asset'):
            raise ValueError('时间线有空洞、重叠或缺素材')
        end = shot['end_frame']
        asset = shot['asset']
        if media.sha(asset['file']) != asset['sha256']:
            raise ValueError('镜头素材变化，重新预览确认')
        if asset.get('kind') != 'image' and shot['source_in'] + (shot['end_frame'] - shot['start_frame']) / rate > asset.get('video_duration', 0) + 0.01:
            raise ValueError('素材入出点越界')
    if end != data['total_frames']:
        raise ValueError('时间线未完整覆盖目标')
    if data['audio'] and media.sha(data['audio']['file']) != data['audio']['sha256']:
        raise ValueError('原曲已变化')
    if data['lyrics']:
        if not font or not Path(font).is_file():
            raise ValueError('歌词包装须提供有权使用且覆盖目标语言的字体文件')
        font_coverage(font, ''.join(x['text'] for x in data['lyrics']))
        filters = media.run([media.ffmpeg(), '-hide_banner', '-filters']).stdout
        if 'subtitles' not in filters:
            raise ValueError('FFmpeg缺少libass字幕渲染，不能偷换歌词字效')
    else:
        font = None
    fingerprint = review.digest([data, str(out), media.sha(font) if font else None])
    return root, row, data, out, fingerprint


def technical_qc(path, data):
    info = media.probe(path)
    rate = float(Fraction(data['fps']))
    if not info['has_video'] or (info['width'], info['height']) != (data['spec']['width'], data['spec']['height']):
        raise ValueError('成片实际画幅不符')
    if abs(info['fps'] - rate) > 0.02 or abs(info['duration'] - data['duration']) > max(1 / rate, 0.06):
        raise ValueError('成片实际帧率或时长不符')
    if info.get('decoded_frames') != data['total_frames']:
        raise ValueError('最终成片实际帧数与时间线不一致')
    if info['has_audio']:
        import music
        _, samples = music.audio_samples(path)
        if len(samples) / 22050 < data['duration'] - 1 / rate:
            raise ValueError('最终音轨覆盖长度不足')
    if info['has_audio'] != bool(data['audio']):
        raise ValueError('成片音轨策略不符')
    scan = media.run([media.ffmpeg(), '-nostdin', '-hide_banner', '-i', path, '-vf', 'blackdetect=d=0.05:pix_th=0.02', '-an', '-f', 'null', '-'])
    blacks = re.findall(r'black_start:(\S+) black_end:(\S+) black_duration:(\S+)', scan.stderr)
    audio_metrics = None
    if info['has_audio']:
        scan = media.run([media.ffmpeg(), '-nostdin', '-hide_banner', '-i', path, '-vn', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])
        matches = re.findall(r'\{\s*"input_i".*?\}', scan.stderr, re.S)
        audio_metrics = json.loads(matches[-1]) if matches else {'status': 'not_reported'}
    cuts = []
    for shot in data['shots']:
        if shot.get('cut_beat') is not None:
            error = abs(shot['start_frame'] / rate - shot['cut_beat'])
            if error > 1 / rate + 1e-6:
                raise ValueError('声明卡点偏差超过一输出帧')
            cuts.append({'shot': shot['id'], 'error_seconds': error})
    return {'technical': 'passed', 'media': info, 'cut_errors': cuts, 'black_intervals': blacks,
            'audio_metrics': audio_metrics, 'visual': 'needs_review', 'characters': 'manual_review_required',
            'lyrics': 'confirmed_line_level_flat_fade' if data['lyrics'] else 'not_requested',
            'warnings': ['检测到黑场，需判断是否为创作意图'] if blacks else [],
            'method': 'actual_decode_and_metadata_not_model_simulation'}


def render(root, output, approved=None, font=None):
    root, row, data, out, fingerprint = inspect(root, output, font)
    pending = root / f'render-review-v{data["version"]:04d}.json'
    with jobs.state_lock(pending):
        saved = json.loads(pending.read_text()) if pending.exists() else {}
        if approved is None:
            if saved.get('fingerprint') != fingerprint or saved.get('used'):
                saved = {'id': secrets.token_hex(16), 'fingerprint': fingerprint, 'used': False}
                jobs.save(pending, saved)
            return {'status': 'awaiting_render_confirmation', 'review_id': saved['id'], 'timeline': data,
                    'file': str(out), 'generation_tasks': 0, 'audio_policy': data['spec']['audio_policy'],
                    'letterbox': 'contain_no_stretch', 'lyrics_style': data['lyrics_style']}
        if saved.get('id') != approved or saved.get('fingerprint') != fingerprint or saved.get('used'):
            raise ValueError('合成确认已失效或已用，重新预览')
        saved['used'] = True
        jobs.save(pending, saved)
    out.parent.mkdir(parents=True, exist_ok=True)
    exe = media.ffmpeg()
    rate = data['fps']
    w, h = data['spec']['width'], data['spec']['height']
    try:
        with tempfile.TemporaryDirectory(prefix='.mv-render-', dir=out.parent) as tmp:
            tmp = Path(tmp)
            parts = []
            for i, shot in enumerate(data['shots']):
                part = tmp / f'segment-{i:04d}.mp4'
                asset = shot['asset']
                argv = [exe, '-nostdin', '-v', 'error']
                if asset.get('kind') == 'image':
                    argv += ['-loop', '1', '-i', asset['file']]
                else:
                    argv += ['-ss', str(shot['source_in']), '-i', asset['file']]
                vf = f'scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={rate},format=yuv420p'
                argv += ['-an', '-vf', vf, '-frames:v', str(shot['end_frame'] - shot['start_frame']),
                         '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-threads', '2', str(part)]
                media.run(argv)
                actual_part = media.probe(part)
                if actual_part.get('decoded_frames') != shot['end_frame'] - shot['start_frame']:
                    raise ValueError('镜头实际输出缺帧，不能用后续音轨或容器时长掩盖')
                parts.append(part)
            concat = tmp / 'concat.txt'
            concat.write_text(''.join(f"file '{p.name}'\n" for p in parts), encoding='utf-8')
            composed = tmp / 'composed.mp4'
            argv = [exe, '-nostdin', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', str(concat)]
            if data['audio']:
                argv += ['-i', data['audio']['file'], '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k']
            else:
                argv += ['-map', '0:v:0', '-an']
            if data['lyrics']:
                font_dir = tmp / 'fonts'; font_dir.mkdir()
                shutil.copyfile(font, font_dir / Path(font).name)
                ass = tmp / 'lyrics.ass'; make_ass(data, ass, font)
                # Controlled temp directory; no user text is inserted into filter syntax.
                escaped = str(ass).replace('\\', '\\\\').replace(':', '\\:').replace("'", "\\'")
                fonts = str(font_dir).replace(':', '\\:').replace("'", "\\'")
                argv += ['-vf', f"subtitles=filename='{escaped}':fontsdir='{fonts}'", '-c:v', 'libx264', '-crf', '20', '-threads', '2']
            else:
                argv += ['-c:v', 'copy']
            argv += ['-t', str(data['duration']), '-movflags', '+faststart', str(composed)]
            media.run(argv)
            qc = technical_qc(composed, data)
            os.link(composed, out)
            qc['media']['file'] = str(out)
        qc_path = root / f'qc-v{data["version"]:04d}-{fingerprint[:8]}.json'
        media.save_new(qc_path, qc)
        with jobs.state_lock(root / 'project.json'):
            root, current = project.load(root)
            record = {'timeline_version': data['version'], 'file': str(out), 'sha256': media.sha(out),
                      'qc_file': str(qc_path), 'technical_qc': 'passed', 'visual_qc': 'needs_review', 'fingerprint': fingerprint}
            current['renders'].append(record)
            current['events'].append({'event': 'render_local_saved', 'timeline': data['version'], 'file_sha256': record['sha256']})
            project.save(root, current)
        return {'status': 'local_saved', 'file': str(out), 'qc': qc, 'generation_tasks': 0}
    except Exception:
        root, current = project.load(root)
        current['events'].append({'event': 'render_failed', 'timeline': data['version']})
        project.save(root, current)
        raise
