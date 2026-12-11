#!/usr/bin/env python3
"""Make an original-audio HLG style preview directly from reviewed source cuts."""
import argparse
import copy
import json
from pathlib import Path
import subprocess
import sys
import time
from analysis_cache import digest, fingerprint, integer, load_cache, materialize, write_json
from media_io import FileScope, MEDIA_INPUT, add_scope_arguments

SCRIPTS = Path(__file__).resolve().parent


def select_clips(edit, selection, review_clips=None):
    lengths = [integer(c['end_frame_exclusive'], 'end') - integer(c['start_frame'], 'start') for c in edit['clips']]
    if not lengths or min(lengths) <= 0:
        raise ValueError('Need nonempty positive cut ranges.')
    def indices_for(value, option):
        indices = [int(n) - 1 for n in value.split(',')]
        if not indices or indices != sorted(set(indices)) or min(indices) < 0 or max(indices) >= len(lengths):
            raise ValueError(f'{option} must contain distinct, increasing one-based clip numbers.')
        return indices
    indices = list(range(len(lengths))) if selection is None else indices_for(selection, '--clips')
    if review_clips is not None:
        indices = sorted(set(indices) | set(indices_for(review_clips, '--review-clips')))
    old, new, spans = 0, 0, []
    for i, length in enumerate(lengths):
        if i in indices:
            spans.append((old, old + length, new))
            new += length
        old += length
    return dict(fps=edit['fps'], clips=[edit['clips'][i] for i in indices]), spans, old, [i + 1 for i in indices]


def remap_cards(cards, spans, total):
    def mapped(frame):
        integer(frame, 'score result frame')
        if frame > total:
            raise ValueError('Result is outside the full edit.')
        return sum(max(0, min(frame, end) - start) for start, end, _ in spans)
    result, previous = [], 0
    for card in cards:
        start, end = integer(card['start_frame'], 'card start'), integer(card['end_frame_exclusive'], 'card end', 1)
        if not previous <= start < end <= total:
            raise ValueError('Invalid/overlapping scorecard intervals in the full edit.')
        previous = end
        for a, b, offset in spans:
            lo, hi = max(a, start), min(b, end)
            if lo >= hi:
                continue
            item = copy.deepcopy(card)
            item.update(start_frame=offset + lo - a, end_frame_exclusive=offset + hi - a)
            for scored in [item, *item.get('completed_holes', [])]:
                if scored.get('result_after_frame') is not None:
                    if scored['result_after_frame'] > start:
                        raise ValueError('Score appears before its confirmed result in the full edit.')
                    scored['result_after_frame'] = mapped(scored['result_after_frame'])
            result.append(item)
    return sorted(result, key=lambda c: c['start_frame'])


def geometry(cache, edit, canvas, short_edge):
    integer(short_edge, 'short edge', 64)
    if short_edge > 1080:
        raise ValueError('This is a preview tool; short edge must be <= 1080.')
    width, height = [round(v * short_edge / min(canvas)) for v in canvas]
    if width % 2 or height % 2 or abs(width / height - canvas[0] / canvas[1]) > .0001:
        raise ValueError('Choose a short edge yielding even dimensions and the same aspect ratio.')
    sources = {s['source_path']: s for s in cache['sources']}
    for clip in edit['clips']:
        video = next(s for s in sources[clip['source_path']]['probe']['streams'] if s['codec_type'] == 'video')
        if [video.get(k) for k in ('color_primaries', 'color_transfer', 'color_space')] != ['bt2020', 'arib-std-b67', 'bt2020nc']:
            raise ValueError('Preview requires native BT.2020 HLG; never relabel SDR/PQ.')
        if video.get('pix_fmt') not in ('yuv420p10le', 'p010le') or video.get('sample_aspect_ratio', '1:1') not in ('1:1', 'N/A'):
            raise ValueError('Preview requires 10-bit 4:2:0 with square pixels.')
        rotations = [s.get('rotation', 0) for s in video.get('side_data_list', []) if 'rotation' in s]
        rotation = float(rotations[0] if rotations else video.get('tags', {}).get('rotate', 0)) % 360
        if rotation not in (0, 90, 180, 270):
            raise ValueError('Unsupported display rotation; normalize deliberately.')
        sw, sh = video['width'], video['height']
        if rotation in (90, 270):
            sw, sh = sh, sw
        if abs(sw / sh - canvas[0] / canvas[1]) > .0001 or width > sw or height > sh:
            raise ValueError('Review canvas must match the upright uncropped source; no proxy upscaling.')
    return width, height


def proxy_command(edit, width, height, output):
    fps = edit['fps']
    command = ['ffmpeg', '-v', 'error', '-n', '-filter_complex_threads', '1']
    filters, labels, count = [], [], 0
    for i, clip in enumerate(edit['clips']):
        length = clip['end_frame_exclusive'] - clip['start_frame']
        command += ['-hwaccel', 'videotoolbox', *MEDIA_INPUT, '-ss', f"{clip['start_frame']/fps:.9f}",
                    '-t', f'{length/fps:.9f}', '-i', clip['source_path']]
        filters.append(f'[{i}:v:0]trim=end_frame={length},setpts=PTS-STARTPTS,scale={width}:{height},setsar=1[v{i}]')
        labels.append(f'[v{i}]')
        count += length
    filters.append(''.join(labels) + f'concat=n={len(labels)}:v=1:a=0[v]')
    return command + ['-filter_complex', ';'.join(filters), '-map', '[v]', '-an', '-map_metadata', '-1',
        '-frames:v', str(count), '-r', str(fps), '-fps_mode', 'cfr', '-c:v', 'hevc_videotoolbox',
        '-allow_sw', '0', '-pix_fmt', 'p010le', '-b:v', '5M', '-color_primaries', 'bt2020',
        '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-tag:v', 'hvc1', str(output)]


def reused_proxy(report, key, scope):
    proxy = report.get('proxy', {})
    if proxy.get('key') != key:
        return None
    for name in ('video', 'pcm', 'audio_video'):
        path = scope.input(proxy[name]['path'])
        if fingerprint(path) != proxy[name]['sha256']:
            raise ValueError('Cached preview media changed; regenerate with no --reuse.')
    return proxy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('edit', 'analysis', 'output_directory'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--renderer', type=Path, required=True, help='Explicitly supplied, locally compiled render_c in work-dir.')
    parser.add_argument('--scorecards', type=Path)
    parser.add_argument('--clips', help='Reviewed representative clips, e.g. 1,4; default: all supplied cuts.')
    parser.add_argument('--review-clips', help='Also include these changed clips, e.g. 4 for a revised ending; preserve playing order.')
    parser.add_argument('--template', choices=('A', 'B', 'D'), default='A')
    parser.add_argument('--trajectory-style', type=Path, help='Reviewed ball/club colors, width and tail JSON; independent of scorecard template.')
    parser.add_argument('--short-edge', type=int, default=720)
    parser.add_argument('--reuse', type=Path, help='Previous preview.json; reuse matching proxy and original audio.')
    parser.add_argument('--allow-predicted', action='store_true')
    parser.add_argument('--allow-predicted-club', action='store_true')
    add_scope_arguments(parser)
    args = parser.parse_args()
    started = time.perf_counter()
    scope = FileScope(args.work_dir, args.media_root)
    output = scope.output(args.output_directory)
    renderer = scope.input(args.renderer)
    original = json.loads(scope.input(args.edit).read_text())
    selected, spans, total, selected_numbers = select_clips(original, args.clips, args.review_clips)
    cache = load_cache(args.analysis, scope)
    edit, traces, tracking = materialize(cache, selected, scope, args.allow_predicted, args.allow_predicted_club)
    width, height = geometry(cache, edit, tracking['canvas'], args.short_edge)
    cards = json.loads(scope.input(args.scorecards).read_text()) if args.scorecards else []
    selected_cards = remap_cards(cards, spans, total)
    old_report = json.loads(scope.input(args.reuse).read_text()) if args.reuse else {}
    version = subprocess.check_output(['ffmpeg', '-version'], text=True).splitlines()[0]
    key = digest(dict(fps=edit['fps'], cuts=[{k: c[k] for k in ('source_path', 'start_frame', 'end_frame_exclusive')} for c in edit['clips']],
        sources={s['source_path']: s['sha256'] for s in cache['sources'] if s['source_path'] in {c['source_path'] for c in edit['clips']}},
        width=width, height=height, ffmpeg=version,
        code=[fingerprint(SCRIPTS / n) for n in ('preview_edit.py', 'finish_audio.py', 'media_io.py')]))
    proxy = reused_proxy(old_report, key, scope)
    output.mkdir()
    for name, data in [('edit.json', edit), ('traces.json', traces), ('tracking.json', tracking), ('scorecards.json', selected_cards)]:
        write_json(output / name, data)
    stages = [{'stage': 'validate_and_reuse_analysis', 'seconds': time.perf_counter() - started}]
    def run(stage, command):
        begin = time.perf_counter()
        result = subprocess.run(list(map(str, command)), capture_output=True, text=True)
        with (output / f'{stage}.log').open('x') as log:
            log.write(result.stdout + result.stderr)
        stages.append(dict(stage=stage, seconds=time.perf_counter() - begin, returncode=result.returncode))
        if result.returncode:
            raise ValueError(f'{stage} failed; see {output / (stage + ".log")}: {result.stderr[-1200:]}')
        return result.stdout
    flags = ['--work-dir', str(scope.work)]
    for root in args.media_root or []:
        flags += ['--media-root', str(root)]
    hit = proxy is not None
    if not hit:
        run('proxy', proxy_command(edit, width, height, output / 'proxy.mov'))
        run('original_audio', [sys.executable, SCRIPTS / 'finish_audio.py', output / 'edit.json',
            output / 'proxy.mov', output / 'original.f32', output / 'proxy-audio.mov', *flags])
        proxy = dict(key=key)
        for name, filename in [('video', 'proxy.mov'), ('pcm', 'original.f32'), ('audio_video', 'proxy-audio.mov')]:
            path = output / filename
            proxy[name] = dict(path=str(path), sha256=fingerprint(path))
    trajectory_flags = ['--trajectory-style', scope.input(args.trajectory_style)] if args.trajectory_style else []
    rendered = run('render', [renderer, proxy['video']['path'], output / 'traces.json', output / 'styled.mov',
        edit['fps'], *tracking['canvas'], output / 'scorecards.json', '--template', args.template, *trajectory_flags, *flags])
    trajectory_style = json.loads(next(line.split(': ', 1)[1] for line in rendered.splitlines() if line.startswith('Trajectory style: ')))
    write_json(output / 'trajectory-style.json', trajectory_style)
    regions = json.loads(next(line.split(': ', 1)[1] for line in rendered.splitlines() if line.startswith('Overlay regions: ')))
    write_json(output / 'overlay-regions.json', regions)
    run('mux', ['ffmpeg', '-v', 'error', '-n', *MEDIA_INPUT, '-i', output / 'styled.mov',
        *MEDIA_INPUT, '-i', proxy['audio_video']['path'], '-map', '0:v:0', '-map', '1:a:0',
        '-c', 'copy', '-tag:v', 'hvc1', '-movflags', '+faststart', output / 'preview.mov'])
    run('verify', [sys.executable, SCRIPTS / 'verify_export.py', output / 'edit.json', proxy['video']['path'],
        proxy['pcm']['path'], output / 'preview.mov', output / 'verification.json',
        '--exclude-regions', output / 'overlay-regions.json', *flags])
    style = dict(template=args.template, canvas=tracking['canvas'], scorecards=cards, trajectory=trajectory_style,
                 renderer_sha256=fingerprint(renderer))
    write_json(output / 'style.json', style)
    report = dict(purpose='style_preview', style_confirmation='pending', style_id=digest(style),
        selected_clip_numbers=selected_numbers,
        preview_id=digest(dict(style=style, edit=edit, analysis_id=cache['analysis_id'])),
        analysis_id=cache['analysis_id'], points_reused=len(tracking['points']),
        club_points_reused=len(tracking['club_points']), missing_club_clips=tracking['missing_club_clips'],
        proxy_reused=hit, proxy=proxy, stages=stages, seconds=time.perf_counter() - started,
        preview=str(output / 'preview.mov'), style=str(output / 'style.json'),
        frames=tracking['total_frames'], fps=edit['fps'], width=width, height=height,
        limitations='Layout/rhythm preview; native-resolution ball/color review and final full export verification remain required.')
    write_json(output / 'preview.json', report)
    print(json.dumps({k: report[k] for k in ('preview', 'seconds', 'proxy_reused', 'points_reused', 'preview_id')}, ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, OSError, StopIteration, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
