"""Verified media I/O. No model calls, no silent resizing, no overwrite."""
import hashlib
import ipaddress
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib import parse, request


def sha(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def save_new(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('x', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2, allow_nan=False)


def https_url(raw):
    u = parse.urlsplit(raw)
    if u.scheme != 'https' or not u.hostname or u.username or u.password:
        raise ValueError('素材须为无内嵌凭证的HTTPS媒体地址')
    if u.hostname.lower() in ('localhost', 'localhost.localdomain'):
        raise ValueError('不能使用本机地址')
    try:
        if not ipaddress.ip_address(u.hostname).is_global:
            raise ValueError('不能使用内网IP素材地址')
    except ValueError as exc:
        if '不能使用' in str(exc):
            raise
    return raw


class SecureRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, https_url(newurl))


def bounded_remote(url, target, limit):
    https_url(url)
    req = request.Request(url, headers={'User-Agent': 'kling-music-video/2.0.0', 'Accept-Encoding': 'identity'})
    with request.build_opener(SecureRedirect()).open(req, timeout=30) as src, Path(target).open('xb') as out:
        if int(src.headers.get('Content-Length') or 0) > limit:
            raise ValueError('远程素材超过大小上限')
        total = 0
        while True:
            block = src.read(1024 * 1024)
            if not block:
                break
            total += len(block)
            if total > limit:
                raise ValueError('远程素材超过大小上限')
            out.write(block)
        if not total:
            raise ValueError('远程素材为空')


def image_info(path, api_input=False):
    try:
        from PIL import Image
    except ImportError as exc:
        raise ValueError('缺少Pillow，不能完成真实图片预检') from exc
    path = Path(path).resolve()
    if not path.is_file() or not path.stat().st_size:
        raise ValueError('图片不存在或为空')
    try:
        with Image.open(path) as im:
            fmt = im.format
            im.verify()
        with Image.open(path) as im:
            im.load()
            w, h = im.size
            orientation = im.getexif().get(274, 1)
    except Exception as exc:
        raise ValueError('图片无法真实解码') from exc
    if api_input:
        if fmt not in ('PNG', 'JPEG') or path.stat().st_size > 30 * 1024**2:
            raise ValueError('输入图片须为30MB以内PNG/JPEG')
        if min(w, h) < 300 or not 0.4 <= w / h <= 2.5:
            raise ValueError('图片宽高须至少300px，比例2:5至5:2')
        if orientation not in (1, None):
            raise ValueError('图片带旋转EXIF；请确认后显式规范方向，不静默改变素材')
    return {'file': str(path), 'kind': 'image', 'format': fmt, 'width': w, 'height': h,
            'sha256': sha(path), 'size_bytes': path.stat().st_size}


def ffmpeg():
    value = os.getenv('KLING_FFMPEG') or shutil.which('ffmpeg')
    if value:
        return value
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError) as exc:
        raise ValueError('缺少FFmpeg；安装imageio-ffmpeg或提供KLING_FFMPEG') from exc


def run(argv, timeout=600):
    p = subprocess.run([str(a) for a in argv], capture_output=True, text=True, timeout=timeout)
    if p.returncode:
        raise ValueError('媒体处理失败：' + p.stderr[-1800:])
    return p


def probe(path, decode=True):
    path = Path(path).resolve()
    if not path.is_file() or not path.stat().st_size:
        raise ValueError('媒体不存在或为空')
    exe = os.getenv('KLING_FFPROBE') or shutil.which('ffprobe')
    if exe:
        row = json.loads(run([exe, '-v', 'error', '-show_format', '-show_streams', '-of', 'json', path]).stdout)
        v = next((s for s in row['streams'] if s['codec_type'] == 'video'), None)
        a = next((s for s in row['streams'] if s['codec_type'] == 'audio'), None)
        duration = float(row.get('format', {}).get('duration') or (v or a or {}).get('duration') or 0)
        rate = (v or {}).get('avg_frame_rate', '0/1').split('/')
        fps = float(rate[0]) / float(rate[1]) if float(rate[1]) else 0
        info = {'duration': duration, 'width': (v or {}).get('width'), 'height': (v or {}).get('height'),
                'fps': fps, 'has_video': bool(v), 'has_audio': bool(a), 'probe': 'ffprobe'}
    else:
        p = subprocess.run([ffmpeg(), '-nostdin', '-hide_banner', '-i', str(path)], capture_output=True, text=True)
        text = p.stderr
        m = re.search(r'Duration: (\d+):(\d+):(\d+(?:\.\d+)?)', text)
        if not m:
            raise ValueError('FFmpeg无法识别媒体时长')
        duration = int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])
        video = next((s for s in text.splitlines() if 'Video:' in s), '')
        dim = re.search(r'[, ](\d{2,5})x(\d{2,5})', video)
        rate = re.search(r'(\d+(?:\.\d+)?) fps', video)
        info = {'duration': duration, 'width': int(dim[1]) if dim else None, 'height': int(dim[2]) if dim else None,
                'fps': float(rate[1]) if rate else 0, 'has_video': bool(video), 'has_audio': 'Audio:' in text,
                'probe': 'ffmpeg_input_metadata', 'duration_precision_seconds': 0.01}
    if info['duration'] <= 0:
        raise ValueError('媒体时长无效')
    if decode:
        argv = [ffmpeg(), '-nostdin', '-v', 'error', '-xerror', '-i', path, '-map', '0:v:0?', '-map', '0:a:0?']
        if info['has_video']:
            argv += ['-fps_mode', 'passthrough']
        decoded = run(argv + ['-progress', 'pipe:1', '-f', 'null', '-'])
        frames = [int(x) for x in re.findall(r'^frame=(\d+)', decoded.stdout, re.M)]
        info['decoded_frames'] = max(frames, default=0)
        if info['has_video']:
            if not info['decoded_frames'] or info['fps'] <= 0:
                raise ValueError('视频没有可验证的实际帧数')
            info['video_duration'] = info['decoded_frames'] / info['fps']
    info.update(file=str(path), sha256=sha(path), size_bytes=path.stat().st_size, decoded=decode)
    return info


def source_video(url, verify=False):
    https_url(url)
    if not verify:
        raise ValueError('参考片须先以--verify-remote真实下载预检；分享页不等于媒体')
    with tempfile.TemporaryDirectory(prefix='kling-mv-input-') as tmp:
        path = Path(tmp) / 'reference.mp4'
        bounded_remote(url, path, 300 * 1024**2)
        info = probe(path)
        if not info['has_video'] or not 3 <= info['video_duration'] <= 30:
            raise ValueError('参考视频须为3–30秒')
        w, h = info['width'], info['height']
        if not w or not h or not 700 <= min(w, h) <= max(w, h) <= 4553 or w * h > 8294400 or not 0.4 <= w / h <= 2.5:
            raise ValueError('参考视频尺寸或比例不合规')
        if not 24 <= info['fps'] <= 60:
            raise ValueError('参考视频帧率须为24–60')
        info.pop('file')
        info['source_url'] = url
        return info


def prompt_check(text, action, refs=0):
    if not text.strip():
        raise ValueError('提示词为空')
    if action == 'image':
        english, other = (50000, 21000) if refs <= 7 else (10000, 4200)
    else:
        english, other = 26000, 11000
    ascii_count = sum(ord(c) < 128 for c in text)
    if ascii_count / english + (len(text) - ascii_count) / other > 1:
        raise ValueError('提示词超过当前路由与参考数量的官方加权上限；不可擅自删字')
    return text


def check_tools():
    from PIL import Image
    import numpy
    exe = ffmpeg()
    version = run([exe, '-version'], 30).stdout.splitlines()[0]
    return {'ffmpeg': version, 'pillow': Image.__version__, 'numpy': numpy.__version__,
            'ffprobe': bool(os.getenv('KLING_FFPROBE') or shutil.which('ffprobe'))}
