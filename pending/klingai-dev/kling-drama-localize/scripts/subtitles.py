"""中文原声转写、时间校准、对照翻译稿与英文字幕烧录。"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
from pathlib import Path

from local_media import ffmpeg, number, output, probe, run


def read_srt(file):
    rows = []
    time_pattern = r'(\d+):([0-5]\d):([0-5]\d)[,.](\d{3})'
    def seconds(parts):
        h,m,s,ms = map(int,parts)
        return h*3600 + m*60+s+ms/1000
    for i,block in enumerate(re.split(r'\n[ \t]*\n', Path(file).read_text(encoding='utf-8-sig').strip()),1):
        lines = block.splitlines()
        if lines and lines[0].strip().isdigit():
            lines.pop(0)
        match = re.fullmatch(time_pattern+r'\s*-->\s*'+time_pattern,lines[0].strip()) if lines else None
        if not match or len(lines)<2:
            raise ValueError(f'字幕段 {i} 缺少时间码或正文')
        rows.append({'id':i,'start':seconds(match.groups()[:4]),'end':seconds(match.groups()[4:]),
                     'zh':' '.join(x.strip() for x in lines[1:]).strip(), 'en':''})
    return rows


def validate(rows, duration):
    if not rows:
        raise ValueError('没有可用对白')
    previous = 0
    for i,r in enumerate(rows,1):
        start, end = number(r['start']), number(r['end'])
        if r['id']!=i or start<previous or end<=start or end>duration+.025 or not str(r['zh']).strip():
            raise ValueError(f'第 {i} 条字幕有重叠、越界、空原文或编号错误')
        previous = end


def transcribe(video, model):
    from faster_whisper import WhisperModel
    path = Path(model).resolve(strict=True)
    if not path.is_dir():
        raise ValueError('请指定已安装的本地 faster-whisper 模型目录')
    with tempfile.TemporaryDirectory() as directory:
        wav = Path(directory)/'mono.wav'
        run(['-i',video,'-vn','-ac',1,'-ar',16000,wav])
        segments,_ = WhisperModel(str(path),device='cpu',compute_type='int8',local_files_only=True).transcribe(
            str(wav), language='zh', word_timestamps=True, vad_filter=True)
        rows = []
        for segment in segments:
            if not segment.text.strip():
                continue
            words = segment.words or []
            rows.append({'id':len(rows)+1,'start':round(words[0].start if words else segment.start,3),
                         'end':round(words[-1].end if words else segment.end,3),'zh':segment.text.strip(),'en':''})
    return rows


def align(rows, video):
    p = subprocess.run([ffmpeg(),'-nostdin','-hide_banner','-i',str(video),'-vn','-af','silencedetect=n=-38dB:d=0.12',
                        '-f','null','-'],capture_output=True)
    if p.returncode:
        raise ValueError('无法提取静音边界')
    log = p.stderr.decode(errors='replace')
    starts = list(map(float,re.findall(r'silence_end: ([\d.]+)',log)))
    ends = list(map(float,re.findall(r'silence_start: ([\d.]+)',log)))
    for i,r in enumerate(rows):
        before = rows[i-1]['end'] if i else 0
        after = rows[i+1]['start'] if i+1<len(rows) else float('inf')
        for key, candidates in [('start',starts),('end',ends)]:
            bounds = (before,r['end']-.08) if key=='start' else (r['start']+.08,after)
            nearby = [n for n in candidates if bounds[0]<=n<=bounds[1] and abs(n-r[key])<=.16]
            if nearby:
                r[key]=round(min(nearby,key=lambda n:abs(n-r[key])),3)


def timestamp(value):
    ms = round(value*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'


def finish(video, cues, folder, margin=18):
    if not 0 <= margin <= 100:
        raise ValueError("字幕底边距须为 0–100（ASS 坐标）")
    rows=json.loads(Path(cues).read_text(encoding='utf-8'))
    info=probe(video)
    validate(rows, info['seconds'])
    if any(not isinstance(r['en'],str) or not r['en'].strip() for r in rows):
        raise ValueError('请按 id 完成所有英文字幕')
    folder=Path(folder).resolve()
    folder.parent.mkdir(parents=True,exist_ok=True)
    folder.mkdir(exist_ok=False)
    try:
        srt, review = [], []
        for r in rows:
            line = ' '.join(r['en'].split())
            if any(c in line for c in '<>{}'+chr(92)):
                raise ValueError('字幕使用纯文本，不能包含样式控制符')
            lines=textwrap.wrap(line,width=42,break_long_words=False,break_on_hyphens=False)
            cps=len(line)/(r['end']-r['start'])
            srt.append(f"{r['id']}\n{timestamp(r['start'])} --> {timestamp(r['end'])}\n"+'\n'.join(lines))
            if cps>20 or len(lines)>2 or any(len(l)>42 for l in lines):
                review.append({'id':r['id'],'characters_per_second':round(cps,2),'lines':len(lines),'text':line})
        (folder/'english.srt').write_text('\n\n'.join(srt)+'\n',encoding='utf-8')
        (folder/'bilingual.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
        (folder/'timing-review.json').write_text(json.dumps(review,ensure_ascii=False,indent=2),encoding='utf-8')
        vf=f"subtitles=english.srt:force_style='FontName=Arial,FontSize=18,Outline=1,MarginV={margin}'"
        args=['-i',Path(video).resolve(),'-map','0:v:0','-map','0:a?','-vf',vf,
              '-c:v','libx264','-pix_fmt','yuv420p']
        tail=['-movflags','+faststart','subtitled.mp4']
        audio_mode='copy'
        try:
            run(args+['-c:a','copy']+tail,cwd=folder)
        except ValueError as exc:
            if not any(t in str(exc).lower() for t in ('not currently supported in container','could not find tag for codec','codec not supported in container')):
                raise
            (folder/'subtitled.mp4').unlink(missing_ok=True)
            audio_mode='aac'
            run(args+['-c:a','aac','-b:a','192k']+tail,cwd=folder)
    except BaseException:
        shutil.rmtree(folder)
        raise
    return {'file':str(folder/'subtitled.mp4'),'cues':len(rows),'reading_speed_flags':len(review),'audio_mode':audio_mode}


def main():
    p=argparse.ArgumentParser(description=__doc__); sub=p.add_subparsers(dest='action',required=True)
    a=sub.add_parser('prepare'); a.add_argument('video'); a.add_argument('output')
    mode=a.add_mutually_exclusive_group(required=True); mode.add_argument('--zh-srt'); mode.add_argument('--model-dir')
    a.add_argument('--snap-silence',action='store_true')
    a=sub.add_parser('finish'); a.add_argument('video'); a.add_argument('cues'); a.add_argument('new_folder'); a.add_argument('--margin',type=int,default=18,help='字幕距底边（ASS 坐标）')
    args=p.parse_args()
    if args.action=='prepare':
        meta=probe(args.video)
        if not meta['width'] or not meta['seconds'] or (not args.zh_srt and not meta['audio']):
            raise ValueError('请提供含有效时间轴的视频，原声转写需要音轨')
        rows=read_srt(args.zh_srt) if args.zh_srt else transcribe(args.video,args.model_dir)
        validate(rows,meta['seconds'])
        if args.snap_silence:
            align(rows,args.video)
            validate(rows,meta['seconds'])
        with output(args.output) as out:
            out.write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
        result={'file':args.output,'cues':len(rows)}
    else:
        result=finish(args.video,args.cues,args.new_folder,args.margin)
    print(json.dumps(result,ensure_ascii=False))


if __name__=='__main__':
    try:
        main()
    except ImportError:
        sys.exit('原声转写需要 faster-whisper 和本地模型，或用 --zh-srt 导入已有时间码字幕。')
    except (ValueError,KeyError,OSError) as exc:
        sys.exit(str(exc))
