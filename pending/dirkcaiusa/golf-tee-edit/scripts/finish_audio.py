#!/usr/bin/env python3
"""Cut source audio to one continuous PCM track, then mux a video-only master."""
import argparse
import json
from pathlib import Path
import subprocess
from media_io import FileScope, MEDIA_INPUT, PCM_INPUT, add_scope_arguments


def probe(path):
    return json.loads(subprocess.check_output([
        'ffprobe', '-v', 'error', *MEDIA_INPUT, '-show_streams', '-show_format', '-of', 'json', str(path)]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('edit', 'video', 'pcm', 'output'):
        parser.add_argument(name, type=Path)
    add_scope_arguments(parser)
    args = parser.parse_args()
    scope = FileScope(args.work_dir, args.media_root)
    args.edit, args.video = scope.input(args.edit), scope.input(args.video)
    args.pcm, args.output = scope.output(args.pcm), scope.output(args.output)
    edit = json.loads(args.edit.read_text())
    fps, clips = edit['fps'], edit['clips']
    if type(fps) is not int or not 0 < fps <= 120 or not clips:
        raise ValueError('Need a positive integer FPS and nonempty clips.')
    inputs = {args.edit.resolve(), args.video.resolve()}
    for clip in clips:
        start, end = clip['start_frame'], clip['end_frame_exclusive']
        if type(start) is not int or type(end) is not int or not 0 <= start < end:
            raise ValueError('Cut ranges must be nonnegative integer frames with start < end.')
        source = scope.input(clip['source_path'], media=True)
        clip['source_path'] = str(source)
        inputs.add(source.resolve())
    if args.pcm.resolve() == args.output.resolve() or any(p.resolve() in inputs or p.exists() for p in (args.pcm, args.output)):
        raise ValueError('PCM/output paths must be new and distinct from all inputs.')
    if args.output.suffix.lower() not in ('.mov', '.mp4'):
        raise ValueError('Output must be MOV or MP4.')
    duration = sum(c['end_frame_exclusive'] - c['start_frame'] for c in clips) / fps
    video = next(s for s in probe(args.video)['streams'] if s['codec_type'] == 'video')
    if abs(float(video['duration']) - duration) > 1 / fps:
        raise ValueError('Video duration does not match the edit list.')
    with args.pcm.open('xb') as pcm:
        for index, clip in enumerate(clips, 1):
            start = round(clip['start_frame'] * 48000 / fps)
            count = round((clip['end_frame_exclusive'] - clip['start_frame']) * 48000 / fps)
            source = Path(clip['source_path'])
            streams = probe(source)['streams']
            if any(s['codec_type'] == 'audio' for s in streams):
                data = subprocess.check_output([
                    'ffmpeg', '-v', 'error', *MEDIA_INPUT, '-i', str(source), '-map', '0:a:0',
                    '-af', f'aresample=48000,atrim=start_sample={start}:end_sample={start+count},asetpts=PTS-STARTPTS',
                    '-ac', '2', '-ar', '48000', '-f', 'f32le', '-'])
            else:
                data = bytes(count * 8)
            if len(data) != count * 8:
                raise ValueError(f'Audio length mismatch in clip {index}: expected {count} samples, got {len(data)//8}; inspect source timing.')
            pcm.write(data)
    command = ['ffmpeg', '-v', 'error', '-n', *MEDIA_INPUT, '-i', str(args.video),
               *PCM_INPUT, '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', str(args.pcm),
               '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k']
    if video['codec_name'] == 'hevc':
        command += ['-tag:v', 'hvc1']
    subprocess.run(command + ['-movflags', '+faststart', str(args.output)], check=True)
    print(f'Wrote {args.output}: {len(clips)} cuts, {duration:.3f}s; reference PCM: {args.pcm}')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError, StopIteration, subprocess.CalledProcessError) as error:
        raise SystemExit(f'Error: {error}')
