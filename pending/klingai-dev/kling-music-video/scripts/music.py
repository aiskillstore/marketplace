"""Local spectral-flux beat candidates, manual timecodes, and LRC parsing."""
import json
import re
import subprocess
from pathlib import Path
import numpy as np
import media


def lrc(path, duration):
    text = Path(path).read_text(encoding='utf-8-sig')
    off = re.search(r'\[offset:([+-]?\d+)\]', text)
    offset = int(off[1]) / 1000 if off else 0
    rows = []
    for line in text.splitlines():
        stamps = re.findall(r'\[(\d+):(\d+(?:\.\d+)?)\]', line)
        content = re.sub(r'\[[^\]]*\]', '', line).strip()
        if stamps and content:
            for minute, second in stamps:
                t = int(minute) * 60 + float(second) + offset
                if not 0 <= t < duration:
                    raise ValueError('歌词时间戳超出原曲')
                rows.append({'start': round(t, 6), 'text': content})
        elif content and not line.startswith('['):
            raise ValueError('纯歌词没有时间戳；请提供LRC或先完成真实对齐')
    rows.sort(key=lambda x: x['start'])
    if any(b['start'] <= a['start'] for a, b in zip(rows, rows[1:])):
        raise ValueError('歌词时间戳重复或冲突')
    for i, row in enumerate(rows):
        row['end'] = rows[i + 1]['start'] if i + 1 < len(rows) else duration
        row['confirmed'] = False
    return rows


def audio_samples(path):
    info = media.probe(path)
    if not info['has_audio'] or info['duration'] > 1800:
        raise ValueError('需要30分钟以内有效音轨；不静默截断')
    p = subprocess.run([media.ffmpeg(), '-nostdin', '-v', 'error', '-i', str(path), '-vn', '-ac', '1', '-ar', '22050', '-f', 'f32le', '-'],
                       capture_output=True, timeout=600)
    if p.returncode:
        raise ValueError('音频解码失败')
    samples = np.frombuffer(p.stdout, dtype='<f4').copy()
    if len(samples) < 1024 or not np.isfinite(samples).all():
        raise ValueError('音频过短或存在异常样本')
    return info, samples


def analyze(audio, lyrics=None, manual=None):
    info, samples = audio_samples(audio)
    sr, win, hop = 22050, 1024, 220
    frames = np.lib.stride_tricks.sliding_window_view(samples, win)[::hop]
    window = np.hanning(win)
    flux, energy = [], []
    prev = np.zeros(win // 2 + 1)
    for begin in range(0, len(frames), 1024):
        block = frames[begin:begin + 1024]
        spec = np.abs(np.fft.rfft(block * window, axis=1))
        before = np.vstack([prev, spec[:-1]])
        flux.extend(np.maximum(spec - before, 0).sum(axis=1))
        energy.extend(np.sqrt(np.mean(block**2, axis=1)))
        prev = spec[-1]
    flux = np.asarray(flux)
    energy = np.asarray(energy)
    threshold = np.median(flux) + np.std(flux) * 0.35
    peaks = np.where((flux[1:-1] > flux[:-2]) & (flux[1:-1] >= flux[2:]) & (flux[1:-1] > threshold))[0] + 1
    chosen = []
    for index in peaks:
        if not chosen or (index - chosen[-1]) * hop / sr >= 0.22:
            chosen.append(int(index))
        elif flux[index] > flux[chosen[-1]]:
            chosen[-1] = int(index)
    times = [round((i * hop + win / 2) / sr, 6) for i in chosen]
    bpm, confidence = None, 0.0
    if len(flux) > 200 and flux.max() > 0 and len(times) >= 3:
        centered = flux - flux.mean()
        n = 1 << (2 * len(centered) - 1).bit_length()
        spectrum = np.fft.rfft(centered, n=n)
        corr = np.fft.irfft(spectrum * spectrum.conjugate(), n=n)[:len(centered)]
        lo, hi = int(60 / 200 * sr / hop), min(len(corr) - 1, int(60 / 45 * sr / hop))
        if hi > lo:
            lag = lo + int(np.argmax(corr[lo:hi + 1]))
            bpm = round(60 * sr / (hop * lag), 2)
            confidence = round(float(max(0, min(1, corr[lag] / max(corr[0], 1e-9)))), 3)
    duration = len(samples) / sr
    boundaries = [0.0]
    # Energy-change proposals only; never assert verse/chorus or downbeats.
    for t in np.arange(8, duration - 4, 2):
        index = int(t * sr / hop)
        a = energy[max(0, index - 200):index].mean()
        b = energy[index:index + 200].mean()
        if max(a, b) > 0.01 and abs(a - b) / max(a, b) > 0.45 and t - boundaries[-1] >= 4:
            boundaries.append(float(t))
    boundaries.append(duration)
    result = {'audio': info, 'decoded_duration': duration, 'bpm_candidate': bpm, 'confidence': confidence,
              'method': 'spectral_flux_autocorrelation', 'beats': times, 'beats_confirmed': False,
              'beat_semantics': 'onset_candidates_not_verified_downbeats',
              'sections': [{'start': a, 'end': b, 'label': '能量段候选', 'confirmed': False}
                           for a, b in zip(boundaries, boundaries[1:])],
              'lyrics': lrc(lyrics, duration) if lyrics else [], 'lyrics_source': str(Path(lyrics).resolve()) if lyrics else None,
              'lyrics_sha256': media.sha(lyrics) if lyrics else None}
    if manual:
        row = json.loads(Path(manual).read_text(encoding='utf-8-sig'))
        beats = row.get('beats', [])
        if not isinstance(beats, list) or any(type(t) not in (int, float) or not np.isfinite(t) or not 0 <= t <= duration for t in beats):
            raise ValueError('人工拍点须为原曲范围内有限秒数')
        if beats != sorted(set(beats)):
            raise ValueError('人工拍点须严格递增且不重复')
        result.update(beats=beats, beats_confirmed=row.get('confirmed') is True, beat_semantics='manual_timecodes',
                      manual_source=str(Path(manual).resolve()), manual_sha256=media.sha(manual))
        if row.get('lyrics_confirmed') is True:
            for line in result['lyrics']:
                line['confirmed'] = True
    result['warnings'] = []
    if not result['beats_confirmed']:
        result['warnings'].append('拍点为候选，请试听并校正；未确认不得承诺精准卡点')
    if result['lyrics'] and not all(x['confirmed'] for x in result['lyrics']):
        result['warnings'].append('LRC时码需与实际音轨校准；不把导入当作同步验收')
    if confidence < 0.25:
        result['warnings'].append('节拍估计置信度低；变速/弱起建议导入人工时间码')
    return result
