"""从同一份片头文案生成可编辑 HTML，或本地渲染漏光电影帧。"""
import argparse
import base64
import html
import json
import os
import re
import subprocess
import sys
from pathlib import Path

from local_media import ffmpeg, number, output, probe, run

FIELDS=('kicker','headline-line-1','headline-line-2','subline','figure')


def config(file, *, load_background=True):
    source=Path(file).resolve()
    d=json.loads(source.read_text(encoding='utf-8'))
    if not str(d.get('headline-line-1','')).strip():
        raise ValueError('缺少首行标题 headline-line-1')
    for key in FIELDS:
        if not isinstance(d.get(key,''),str):
            raise ValueError(f'{key} 应为文本')
        d.setdefault(key,'')
    d.setdefault('width',1920); d.setdefault('height',1080); d.setdefault('fps',60); d.setdefault('duration',15)
    w,h,fps=d['width'],d['height'],d['fps']
    if not all(type(v) is int for v in (w,h,fps)) or not (64<=w<=4096 and 64<=h<=4096 and w%2==h%2==0 and 1<=fps<=60 and .25<=number(d['duration'])<=120):
        raise ValueError('尺寸须为偶数；帧率 1–60；时长 0.25–120 秒')
    if load_background and d.get('background'):
        d['background']=source.parent/d['background']
        img=d['background'].read_bytes()
        if img.startswith(b'\x89PNG\r\n\x1a\n'):
            d['mime']='image/png'
        elif img.startswith(b'\xff\xd8\xff'):
            d['mime']='image/jpeg'
        else:
            raise ValueError('请使用 PNG/JPEG 底图')
    return d


def write_html(d, result):
    raw=(Path(__file__).resolve().parents[1]/'assets/template.html').read_text(encoding='utf-8')
    for key in FIELDS:
        raw,n=re.subn(r'(data-copy="'+key+r'">)[^<]*(</)',lambda m:m[1]+html.escape(d[key])+m[2],raw)
        if n!=1:
            raise ValueError('缺少模板槽位 '+key)
    for var,v in [('dur',str(d['duration'])+'s'),('stage-w',str(d['width'])+'px'),('stage-h',str(d['height'])+'px')]:
        raw=re.sub(r'(--'+var+r': )[^;]+;',lambda m:m[1]+v+';',raw,count=1)
    if d.get('background'):
        encoded=base64.b64encode(d['background'].read_bytes()).decode('ascii')
        raw=raw.replace('</style>',".stage { background-image: linear-gradient(#0008,#0008),url(data:"+d['mime']+";base64,"+encoded+"); background-size: cover; background-position: center } \n</style>")
    result.write_text(raw,encoding='utf-8')


TOPS=(.30,.38,.48,.66,.68)
PHASES=((8,16,86,92,.82),(7,16,88,92,1),(11,20,88,92,1),(20,28,88,92,.7),(12,24,88,94,.13))


def title_labels(d, font_path):
    from PIL import Image, ImageDraw, ImageFont
    w,h=d['width'],d['height']
    fonts=[font_path,os.environ.get('KLING_TITLE_FONT'),'/System/Library/Fonts/Supplemental/Songti.ttc',
           '/System/Library/Fonts/PingFang.ttc','/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc',
           '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf','C:/Windows/Fonts/simsun.ttc']
    font=next((str(path) for path in fonts if path and Path(path).is_file()),None)
    if not font:
        raise ValueError('用 --font 指定支持文案语言的 TTF/OTF/TTC 字体')
    sizes=(.022,.092,.092,.026,.16)
    labels=[]
    for k,size in zip(FIELDS,sizes):
        text=d[k]; current=max(9,round(h*size))
        selected=ImageFont.truetype(font,current)
        while current>9 and selected.getlength(text)>.78*w:
            current-=1; selected=ImageFont.truetype(font,current)
        bbox=selected.getbbox(text or ' ')
        label=Image.new('L',(max(1,bbox[2]-bbox[0]+2),max(1,bbox[3]-bbox[1]+2)),0)
        ImageDraw.Draw(label).text((1-bbox[0],1-bbox[1]),text,font=selected,fill=255)
        labels.append(label)
    return labels


def render(d, result, font_path=None):
    import numpy as np
    from PIL import Image, ImageDraw, ImageOps
    w,h,fps = d['width'],d['height'],d['fps']
    def curve(t,keys):
        return float(np.interp(t,*zip(*keys)))
    lw,lh=256,max(72,round(256*h/w))
    yy,xx=np.mgrid[0:1:complex(lh),0:1:complex(lw)]
    rng=np.random.default_rng(7)
    labels=title_labels(d,font_path)
    base=Image.new('RGB',(w,h),(7,6,5))
    if d.get('background'):
        with Image.open(d['background']) as src:
            base=Image.blend(base,ImageOps.fit(src.convert('RGB'),(w,h)),.46)
    proc=subprocess.Popen([ffmpeg(),'-nostdin','-hide_banner','-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(fps),'-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(result)],stdin=subprocess.PIPE)
    try:
        n=max(2,round(d['duration']*fps))
        for i in range(n):
            t=100*i/(n-1)
            a=curve(t,[(0,0),(6,0),(14,.85),(50,.68),(80,.42),(93,0),(100,0)])
            b=curve(t,[(0,0),(40,0),(48,.8),(60,.6),(70,0),(100,0)])
            radial=np.exp(-((xx-(.82-.0008*t))/.34)**2-((yy-.16)/.40)**2)*a
            sweep=np.exp(-((xx-(1.1-.019*(t-40))+.20*(yy-.5))/.11)**2)*b
            noise=rng.normal(0,1.6,(lh,lw,1))
            glow=np.clip(radial[:,:,None]*[142,62,14]+sweep[:,:,None]*[130,70,22]+noise,0,255).astype('uint8')
            from PIL import ImageChops
            frame=ImageChops.screen(base,Image.fromarray(glow).resize((w,h),Image.Resampling.BILINEAR))
            for j,(label,phase) in enumerate(zip(labels,PHASES)):
                start,peak,fade,end,alpha=phase
                level=curve(t,[(0,0),(start,0),(peak,alpha),(fade,alpha),(end,0),(100,0)])
                if level:
                    x=int(.12*w) if j!=4 else round(.90*w-label.width)
                    y=round(h*TOPS[j]+max(0,peak-t)/(peak-start)*.035*h)
                    frame.paste((244,239,230),(x,y,x+label.width,y+label.height),label.point(lambda p:round(p*level)))
            bar=round(.115*h*min(1,t/4))
            if bar:
                draw=ImageDraw.Draw(frame); draw.rectangle((0,0,w,bar-1),fill='black'); draw.rectangle((0,h-bar,w,h),fill='black')
            if t>92:
                frame=frame.point(lambda v:round(v*(100-t)/8))
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        if proc.wait():
            raise ValueError('FFmpeg 编码失败')
    finally:
        if proc.poll() is None:
            proc.kill(); proc.wait()


def overlay(d, clip, result, font_path=None):
    """Composite the exact user copy over a real video while keeping its audio."""
    from PIL import Image
    info = probe(clip)
    w, h, fps = d['width'], d['height'], d['fps']
    seconds = float(d['duration'])
    if not info['width'] or not info['seconds']:
        raise ValueError('片头底片需要可解码且有时长的视频')
    if info['seconds'] + 1/fps + .005 < seconds:
        raise ValueError(f"底片仅 {info['seconds']} 秒，短于片头 {seconds} 秒；请核对素材与文案时长")
    # Work files sit alongside the temporary output and are removed by output().
    args = ['-i', str(Path(clip).resolve(strict=True))]
    filters = [
        f'[0:v:0]setpts=PTS-STARTPTS,scale={w}:{h}:force_original_aspect_ratio=decrease,'
        f'pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={fps},'
        f'drawbox=x=0:y=0:w=iw:h=ih*0.115:color=black:t=fill,'
        f'drawbox=x=0:y=ih*0.885:w=iw:h=ih*0.115:color=black:t=fill[v0]'
    ]
    current = 0
    for j, label in enumerate(title_labels(d,font_path)):
        if not d[FIELDS[j]]:
            continue
        start, peak, fade, end, alpha = PHASES[j]
        layer = Image.new('RGBA',label.size,(244,239,230,255))
        layer.putalpha(label.point(lambda p: round(p*alpha)))
        image_file = result.parent / f'label-{j}.png'
        layer.save(image_file)
        index = current + 1
        args += ['-loop','1','-framerate',str(fps),'-i',str(image_file)]
        filters.append(f'[{index}:v]format=rgba,fade=t=in:st={seconds*start/100:.4f}:d={seconds*(peak-start)/100:.4f}:alpha=1,'
                       f'fade=t=out:st={seconds*fade/100:.4f}:d={seconds*(end-fade)/100:.4f}:alpha=1[label{index}]')
        x = round(w*.12) if j!=4 else round(w*.90-label.width)
        y = round(h*TOPS[j])
        filters.append(f'[v{current}][label{index}]overlay=x={x}:y={y}:shortest=1[v{index}]')
        current = index
    filters.append(f'[v{current}]fade=t=out:st={seconds*.92:.4f}:d={seconds*.08:.4f},format=yuv420p[out]')
    progress = run(args+['-filter_complex',';'.join(filters),'-map','[out]','-map','0:a:0?','-t',seconds,
                         '-c:v','libx264','-c:a','aac','-movflags','+faststart','-progress','pipe:1',result])
    counts = re.findall(rb'(?m)^frame=\s*(\d+)',progress)
    if not counts or int(counts[-1]) < max(1,round(seconds*fps)-1):
        raise ValueError('底片的视频帧不足以覆盖所选时长，请核对实际画面轨与文案时长')


def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('action',choices=('html','render','overlay'))
    p.add_argument('config'); p.add_argument('output'); p.add_argument('--font')
    p.add_argument('--video',help='overlay 要使用的已生成无字视频')
    a=p.parse_args(); d=config(a.config,load_background=a.action!='overlay')
    if (a.action=='overlay') != bool(a.video):
        p.error('overlay 需要 --video 动态底片；其他操作不使用 --video')
    with output(a.output) as result:
        if a.action=='html':
            write_html(d,result)
        elif a.action=='overlay':
            overlay(d,a.video,result,a.font)
        else:
            render(d,result,a.font)
    print(json.dumps({'file':str(Path(a.output).resolve()),'seconds':d['duration'],'fps':d['fps']},ensure_ascii=False))


if __name__=='__main__':
    try:
        main()
    except (ValueError,OSError,ImportError,KeyError) as exc:
        sys.exit(str(exc))
