#!/usr/bin/env python3
"""Verify exported frames, color, duration and per-shot audio alignment."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import numpy as np
from scipy.signal import correlate, correlation_lags
from media_io import FileScope, MEDIA_INPUT, add_scope_arguments


def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', *MEDIA_INPUT, '-show_streams', '-show_format', '-of', 'json', str(path)]))


def decode(path, height):
    hardware = ['-hwaccel', 'videotoolbox'] if sys.platform == 'darwin' else []
    result = subprocess.run([
        'ffmpeg', '-v', 'error', *hardware, *MEDIA_INPUT, '-i', str(path), '-map', '0:v:0',
        '-vf', f'scale=72:{height}', '-fps_mode', 'passthrough', '-pix_fmt', 'rgb24',
        '-f', 'rawvideo', '-'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
    if result.stderr:
        raise ValueError(result.stderr.decode())
    return np.frombuffer(result.stdout, np.uint8).reshape(-1, height, 72, 3)


def check_timestamps(path, count, fps):
    data = json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', *MEDIA_INPUT, '-select_streams', 'v:0', '-show_packets',
        '-show_entries', 'packet=pts_time,flags', '-of', 'json', str(path)]))
    times = sorted(float(p['pts_time']) for p in data['packets']
                   if 'D' not in p.get('flags', '') and -0.00001 <= float(p['pts_time']) < count/fps-0.00001)
    if len(times) != count or np.max(np.abs(np.array(times) - np.arange(count)/fps)) > .001:
        raise ValueError(f'Frame timestamps differ from the requested CFR grid: {path}')


def background_errors(frames, base, starts, regions, width, height):
    """Compare only the background outside declared graphics at cut starts."""
    rows, cols = frames.shape[1:3]
    for region in regions:
        keys = ('start_frame', 'end_frame_exclusive', 'x', 'y', 'width', 'height')
        if any(type(region.get(k)) is not int for k in keys):
            raise ValueError('Overlay regions require integer frames and pixel coordinates.')
        if not (0 <= region['start_frame'] < region['end_frame_exclusive'] <= len(frames)
                and 0 <= region['x'] < region['x'] + region['width'] <= width
                and 0 <= region['y'] < region['y'] + region['height'] <= height):
            raise ValueError('Overlay region is outside the video/time range.')
    errors = []
    for frame in starts:
        mask = np.ones((rows, cols), dtype=bool)
        for region in regions:
            if region['start_frame'] <= frame < region['end_frame_exclusive']:
                x0 = max(0, int(region['x'] * cols / width) - 1)
                y0 = max(0, int(region['y'] * rows / height) - 1)
                x1 = min(cols, int(np.ceil((region['x'] + region['width']) * cols / width)) + 1)
                y1 = min(rows, int(np.ceil((region['y'] + region['height']) * rows / height)) + 1)
                mask[y0:y1, x0:x1] = False
        if mask.mean() < .5:
            raise ValueError('Not enough unmasked background for a meaningful color check.')
        errors.append(np.abs(frames[frame].astype(float) - base[frame].astype(float))[mask].mean())
    return np.array(errors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('edit', 'master', 'pcm', 'export', 'report'):
        parser.add_argument(name, type=Path)
    parser.add_argument('--exclude-regions', type=Path, help='JSON rectangles for intentionally added graphics; recorded in the report.')
    add_scope_arguments(parser)
    args = parser.parse_args()
    scope = FileScope(args.work_dir, args.media_root)
    args.report = scope.output(args.report)
    for name in ('edit', 'master', 'pcm', 'export'):
        setattr(args, name, scope.input(getattr(args, name)))
    if args.exclude_regions:
        args.exclude_regions = scope.input(args.exclude_regions)
    regions = json.loads(args.exclude_regions.read_text()) if args.exclude_regions else []
    edit = json.loads(args.edit.read_text())
    fps, clips = edit['fps'], edit['clips']
    if type(fps) is not int or not 0 < fps <= 120 or not clips:
        raise ValueError('Need a positive integer FPS and nonempty clips.')
    lengths = []
    for clip in clips:
        start, end = clip['start_frame'], clip['end_frame_exclusive']
        if type(start) is not int or type(end) is not int or not 0 <= start < end:
            raise ValueError('Invalid cut range.')
        lengths.append(end-start)
    expected = sum(lengths)
    info, source = probe(args.export), probe(args.master)
    video = next(s for s in info['streams'] if s['codec_type'] == 'video')
    reference = next(s for s in source['streams'] if s['codec_type'] == 'video')
    properties = ['width', 'height', 'pix_fmt', 'color_primaries', 'color_transfer', 'color_space']
    for key in properties:
        if video.get(key) != reference.get(key):
            raise ValueError(f'Changed video property {key}: {reference.get(key)} -> {video.get(key)}')
    if abs(float(info['format']['duration']) - expected/fps) > 1/fps:
        raise ValueError('Export duration differs from edit list.')
    height = max(2, round(reference['height'] * 72 / reference['width'] / 2) * 2)
    frames, base = decode(args.export, height), decode(args.master, height)
    if len(frames) != expected or len(base) != expected:
        raise ValueError(f'Frame count mismatch: expected {expected}, export {len(frames)}, master {len(base)}')
    check_timestamps(args.master, expected, fps)
    check_timestamps(args.export, expected, fps)
    starts = np.cumsum([0] + lengths[:-1])
    errors = background_errors(frames, base, starts, regions, reference['width'], reference['height'])
    if errors.max() > 2:
        raise ValueError(f'Unexpected cut-start color difference: {errors.tolist()}')
    pcm = np.fromfile(args.pcm, np.float32)
    counts = [round(n * 48000 / fps) for n in lengths]
    if len(pcm) != sum(counts) * 2:
        raise ValueError('Reference PCM length differs from edit list.')
    original = pcm.reshape(-1, 2).mean(axis=1)
    audio = np.frombuffer(subprocess.check_output([
        'ffmpeg', '-v', 'error', *MEDIA_INPUT, '-i', str(args.export), '-map', '0:a:0',
        '-ac', '1', '-ar', '48000', '-f', 'f32le', '-']), np.float32)
    if len(audio) < len(original):
        raise ValueError('Export audio is shorter than source PCM.')
    checks, cursor = [], 0
    for i, count in enumerate(counts, 1):
        margin = min(4800, count // 10)
        x, y = original[cursor+margin:cursor+count-margin], audio[cursor+margin:cursor+count-margin]
        cursor += count
        norm = float(np.linalg.norm(x) * np.linalg.norm(y))
        if norm < 1e-8:
            if np.max(np.abs(x-y)) > 1e-4:
                raise ValueError(f'Silence mismatch in shot {i}.')
            delay, coefficient = 0.0, 1.0
        else:
            values = correlate(y, x, method='fft')
            lags = correlation_lags(len(y), len(x))
            window = np.where(abs(lags) <= 480)[0]
            peak = window[np.argmax(values[window])]
            delay, coefficient = float(lags[peak]/48), float(values[peak]/norm)
        if abs(delay) >= 1 or coefficient < .98:
            raise ValueError(f'Audio mismatch in shot {i}: {delay}ms, correlation {coefficient}.')
        checks.append({'shot': i, 'delay_ms': delay, 'correlation': coefficient})
    report = {'file': str(args.export.resolve()), 'shots': len(clips), 'frames': expected,
              'duration_seconds': float(info['format']['duration']), 'bytes': args.export.stat().st_size,
              'decode': 'passed', 'verified_fps': fps, 'video': {k: video.get(k) for k in properties},
              'cut_start_color_error_0_255': errors.tolist(), 'audio_sync': checks,
              'intentional_overlay_regions': regions,
              'visual_review_required': 'Confirm real strike, full finish and all tracked/occluded ball positions.'}
    with args.report.open('x') as output:
        json.dump(report, output, indent=2, ensure_ascii=False)
    print(json.dumps({'shots': len(clips), 'frames': expected, 'max_audio_delay_ms': max(abs(c['delay_ms']) for c in checks),
                      'max_color_error_0_255': float(errors.max()), 'report': str(args.report)}, ensure_ascii=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, StopIteration, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
