"""本地素材取证、镜头剪切与时间线合成。所有时间单位为秒。"""
import argparse
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path


def ffmpeg():
    return os.environ.get('FFMPEG_BIN') or shutil.which('ffmpeg') or 'ffmpeg'


def run(args, cwd=None):
    p = subprocess.run([ffmpeg(), '-hide_banner', '-nostdin', '-loglevel', 'error', '-n', *map(str, args)],
                       cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=1800)
    if p.returncode:
        raise ValueError(p.stderr.decode(errors='replace')[-2500:] or 'FFmpeg 执行失败')
    return p.stdout


@contextmanager
def output(target):
    dest = Path(target).absolute()
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        raise ValueError(f'输出已存在 {dest}')
    with tempfile.TemporaryDirectory(dir=dest.parent) as directory:
        temp = Path(directory) / ('result' + dest.suffix)
        yield temp
        if not temp.stat().st_size:
            raise ValueError('输出为空')
        os.link(temp, dest)


def ffprobe():
    return os.environ.get('FFPROBE_BIN') or shutil.which('ffprobe') or 'ffprobe'


def probe(file):
    file = Path(file).resolve(strict=True)
    p = subprocess.run([ffprobe(), '-v', 'error', '-show_streams', '-show_format',
                        '-of', 'json', str(file)], capture_output=True, timeout=60)
    if p.returncode:
        raise ValueError('无法探测媒体 ' + file.name)
    data = json.loads(p.stdout)
    streams = data.get('streams', [])
    videos = [s for s in streams if s.get('codec_type') == 'video']
    audios = [s for s in streams if s.get('codec_type') == 'audio']
    if not videos and not audios:
        raise ValueError('媒体没有可用轨道')
    def seconds(value):
        try:
            v = float(value)
            return v if math.isfinite(v) and v > 0 else None
        except (TypeError, ValueError):
            return None
    video = videos[0] if videos else {}
    audio = audios[0] if audios else {}
    container = seconds(data.get('format', {}).get('duration'))
    return {'seconds': container, 'video_seconds': seconds(video.get('duration')),
            'audio_seconds': seconds(audio.get('duration')), 'width': video.get('width'),
            'height': video.get('height'), 'audio': bool(audios), 'streams': streams}


def validate_output(file, planned=None, fps=24, width=None, height=None):
    if not isinstance(fps, int) or not 1 <= fps <= 120:
        raise ValueError('验收帧率无效')
    if planned is not None:
        planned = number(planned, .001)
    meta = probe(file)
    if not meta['width'] or not meta['audio']:
        raise ValueError('成片须包含视频和音频轨')
    tolerance = max(2 / fps, 0.1)
    if planned is not None:
        for field in ('video_seconds', 'audio_seconds'):
            duration = meta[field]
            if duration is None or abs(duration - planned) > tolerance:
                raise ValueError('成片音画时长不符: ' + field)
    if width is not None and (meta['width'], meta['height']) != (width, height):
        raise ValueError('成片尺寸不符')
    if meta['video_seconds'] and meta['audio_seconds'] and abs(meta['video_seconds'] - meta['audio_seconds']) > tolerance:
        raise ValueError('成片音画长度偏差超限')
    # Decode every frame and packet, not merely a nonempty container.
    run(['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-'])
    return {'status': 'passed', 'planned_seconds': planned, 'measured_seconds': meta['seconds'],
            'video_seconds': meta['video_seconds'], 'audio_seconds': meta['audio_seconds'],
            'tolerance_seconds': tolerance, 'full_decode': True}


def number(value, minimum=0):
    value = float(value)
    if not math.isfinite(value) or value < minimum:
        raise ValueError('时间或数值越界')
    return value


def interval(info, start, length):
    start, length = number(start), number(length, .001)
    if info['seconds'] is None or start + length > info['seconds'] + .025:
        raise ValueError('镜头区间超过素材时长')
    return start, length


def frames(source, times, folder):
    meta = probe(source)
    if not meta['width']:
        raise ValueError('需要视频输入')
    times = [number(t) for t in times.split(',')]
    if any(t >= (meta['seconds'] or 0) for t in times):
        raise ValueError('采样时间超出片长')
    folder = Path(folder)
    folder.parent.mkdir(parents=True, exist_ok=True)
    folder.mkdir(exist_ok=False)
    index = []
    try:
        for i, t in enumerate(times, 1):
            file = folder / f'frame-{i:03d}.png'
            run(['-ss', t, '-i', source, '-frames:v', 1, file])
            if not file.is_file():
                raise ValueError(f'{t}s 未解出画面')
            index.append({'sample_seconds': t, 'file': file.name})
        (folder/'index.json').write_text(json.dumps(index, indent=2), encoding='utf-8')
    except BaseException:
        shutil.rmtree(folder)
        raise
    return index


def scenes(source, threshold, target):
    info = probe(source)
    if not info['width'] or not info['seconds'] or not 0 < threshold < 1:
        raise ValueError('需要有时长的视频，threshold 应在 0 到 1 之间')
    filt = f"select='gt(scene,{threshold})',showinfo"
    cmd = [ffmpeg(), '-hide_banner', '-nostdin', '-i', str(source), '-an', '-vf', filt, '-vsync', '0', '-f', 'null', '-']
    result = subprocess.run(cmd, capture_output=True)
    log = result.stderr.decode(errors='replace')
    if result.returncode:
        raise ValueError(log[-2000:])
    points = [0.0] + sorted(set(float(t) for t in re.findall(r'pts_time:([\d.]+)', log)
                                if 0<float(t)<info['seconds'])) + [info['seconds']]
    shots=[{'id':f'S{i+1:02d}', 'source_in':a, 'source_out':b} for i,(a,b) in enumerate(zip(points,points[1:]))]
    with output(target) as temp:
        temp.write_text(json.dumps(shots, indent=2),encoding='utf-8')
    return {'file':str(Path(target).resolve()),'candidate_shots':len(shots)}


def assemble(manifest, dest):
    path = Path(manifest).resolve()
    data = json.loads(path.read_text(encoding='utf-8'))
    width, height, fps = (int(data[k]) for k in ('width','height','fps'))
    if not (16 <= width <= 4096 and 16 <= height <= 4096 and width % 2 == height % 2 == 0 and 1 <= fps <= 120):
        raise ValueError('尺寸须为偶数，帧率应在 1–120 之间')
    shots = data['shots']
    if not shots or len({s['id'] for s in shots}) != len(shots):
        raise ValueError('需要镜头列表和唯一镜号')
    with output(dest) as result:
        durations = []
        for i, shot in enumerate(shots):
            src = path.parent / shot['video']
            meta = probe(src)
            if not meta['width']:
                raise ValueError('缺少视频轨')
            start, length = interval({**meta, 'seconds': meta['video_seconds'] or meta['seconds']}, shot.get('start',0), shot['duration'])
            clip = result.parent / f'shot{i:04d}.mp4'
            args = ['-ss',start,'-t',length,'-i',src]
            voices = shot.get('dialogue',[])
            if shot.get('mute') and (voices or 'audio' in shot):
                raise ValueError(shot['id'] + ' mute 与外部声音互斥')
            if 'audio' in shot:
                if voices:
                    raise ValueError('请将完整混音或分句配音择一写入同一镜头')
                voices = [{'file':shot['audio'], 'at':0}]
            if voices:
                chains, channels = [], []
                for j, line in enumerate(voices, 1):
                    audio = path.parent / line['file']
                    at = number(line.get('at',0))
                    am = probe(audio)
                    if not am['audio'] or not am['seconds'] or am['seconds'] + at > length + .025:
                        raise ValueError(f"{shot['id']} 音轨超出窗口或无法读取，请对齐时长后重试")
                    args += ['-i',audio]
                    chains.append(f'[{j}:a]aresample=48000,adelay={round(at*1000)}:all=1[a{j}]')
                    channels.append(f'[a{j}]')
                chains.append(''.join(channels)+f'amix=inputs={len(voices)}:normalize=0,apad[aout]')
                args += ['-filter_complex',';'.join(chains),'-map','0:v:0','-map','[aout]']
            elif meta['audio'] and not shot.get('mute', False):
                args += ['-map','0:v:0','-map','0:a:0','-af','apad']
            else:
                args += ['-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v:0','-map','1:a']
            vf = f'scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps}'
            run(args+['-vf',vf,'-t',length,'-c:v','libx264','-pix_fmt','yuv420p','-ar',48000,'-ac',2,'-c:a','aac',clip])
            durations.append(length)
        # All concatenation names are generated locally and all streams were normalized.
        listing = result.parent / 'shots.txt'
        listing.write_text(''.join(f"file 'shot{i:04d}.mp4'\nduration {d:.6f}\n" for i,d in enumerate(durations)), encoding='ascii')
        run(['-f','concat','-safe',1,'-i',listing,'-c','copy','-movflags','+faststart',result])
        validation = validate_output(result, sum(durations), fps, width, height)
    return {'file':str(Path(dest).resolve()), 'shots':len(shots),'planned_seconds':round(sum(durations),3), 'validation': validation}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    p = sub.add_parser('probe'); p.add_argument('input')
    p = sub.add_parser('validate'); p.add_argument('input'); p.add_argument('--planned-seconds', type=float); p.add_argument('--fps', type=int, default=24)
    p = sub.add_parser('frames'); p.add_argument('input'); p.add_argument('times',help='逗号分隔的秒数'); p.add_argument('folder')
    p = sub.add_parser('scenes'); p.add_argument('input'); p.add_argument('output'); p.add_argument('--threshold',type=float,default=.30)
    p = sub.add_parser('crop'); p.add_argument('input'); p.add_argument('box',help='原图坐标 x,y,w,h'); p.add_argument('output')
    p = sub.add_parser('cut'); p.add_argument('input'); p.add_argument('start',type=float); p.add_argument('duration',type=float); p.add_argument('output')
    p = sub.add_parser('assemble'); p.add_argument('timeline'); p.add_argument('output')
    p = sub.add_parser('mux'); p.add_argument('input'); p.add_argument('soundtrack'); p.add_argument('output')
    args = parser.parse_args()
    if args.action == 'probe':
        res = probe(args.input)
    elif args.action == 'validate':
        if args.fps < 1 or (args.planned_seconds is not None and args.planned_seconds <= 0):
            raise ValueError('验收参数无效')
        res = validate_output(args.input, args.planned_seconds, args.fps)
    elif args.action == 'frames':
        res = frames(args.input,args.times,args.folder)
    elif args.action == 'scenes':
        res = scenes(args.input,args.threshold,args.output)
    elif args.action == 'assemble':
        res = assemble(args.timeline,args.output)
    else:
        meta = probe(args.input)
        with output(args.output) as out:
            if args.action == 'cut':
                start,length = interval(meta,args.start,args.duration)
                run(['-ss',start,'-i',args.input,'-t',length,'-map','0:v:0','-map','0:a:0?','-c:v','libx264','-c:a','aac',out])
            elif args.action == 'crop':
                x,y,w,h = map(int,args.box.split(','))
                if min(x,y)<0 or min(w,h)<1 or x+w>meta['width'] or y+h>meta['height']:
                    raise ValueError('裁切框超出素材')
                run(['-i',args.input,'-vf',f'crop={w}:{h}:{x}:{y}:exact=1,scale=iw*2:ih*2:flags=neighbor','-frames:v',1,out])
            else:
                if not meta['width'] or not meta['seconds'] or not probe(args.soundtrack)['audio']:
                    raise ValueError('需要视频和可解码的音轨')
                run(['-i',args.input,'-i',args.soundtrack,'-map','0:v:0','-map','1:a:0','-af','apad','-t',meta['seconds'],'-c:v','copy','-c:a','aac','-movflags','+faststart',out])
        res = {'file':str(Path(args.output).resolve())}
    print(json.dumps(res, ensure_ascii=False))


if __name__=='__main__':
    try:
        main()
    except (KeyError,OSError,ValueError,subprocess.TimeoutExpired) as exc:
        sys.exit(str(exc))
