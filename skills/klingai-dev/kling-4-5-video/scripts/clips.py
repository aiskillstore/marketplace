"""本地查看短片、提取衔接帧、把原片和新增片段接成一条 MP4。"""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile


def run(binary, args, *, capture=False):
    result = subprocess.run([binary, "-nostdin", "-hide_banner", *args], stdin=subprocess.DEVNULL,
                            stdout=subprocess.PIPE if capture else subprocess.DEVNULL, stderr=subprocess.PIPE)
    if result.returncode:
        lines = result.stderr.decode("utf-8", "replace").strip().splitlines()
        raise ValueError("FFmpeg 未完成：" + "\n".join(lines[-4:]))
    return result


def input_args(path):
    return ["-protocol_whitelist", "file,pipe", "-i", str(path.resolve(strict=True))]


def inspect(binary, path):
    result = run(binary, [*input_args(path), "-map", "0:V:0", "-an", "-frames:v", "1",
                          "-c:v", "png", "-f", "image2pipe", "pipe:1"], capture=True)
    if not result.stdout.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("无法读取第一帧")
    width, height = struct.unpack(">II", result.stdout[16:24])
    header = result.stderr.decode("utf-8", "replace").split("Stream mapping:")[0]
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", header)
    seconds = None
    if match:
        h, m, s = map(float, match.groups())
        seconds = round(h * 3600 + m * 60 + s, 3)
    return {"width": width, "height": height, "container_seconds": seconds,
            "has_audio": bool(re.search(r"Stream #.*?: Audio:", header))}


def boundary(binary, source, direction, dest):
    # Video Studio 2.1.2: modern FFmpeg removed the old global sync option.
    options = run(binary, ['-h','full'], capture=True)
    sync = ['-fps_mode','passthrough'] if b'-fps_mode' in options.stdout + options.stderr else ['-vsync','0']
    output = ["-map", "0:V:0", "-an", *sync, "-update", "1", str(dest)]
    if direction == "before":
        run(binary, [*input_args(source), "-frames:v", "1", *output])
    else:
        # A container may have only audio near EOF. Decode from the beginning if the tail has no picture.
        run(binary, ["-sseof", "-2", *input_args(source), *output])
        if not dest.exists() or not dest.stat().st_size:
            run(binary, ["-y", *input_args(source), *output])
    if not dest.is_file() or not dest.stat().st_size:
        raise ValueError("没有可用衔接帧")


def normalize(binary, path, info, size, audio, dest):
    w, h = size
    args = input_args(path)
    if audio and not info["has_audio"]:
        args += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
    args += ["-map", "0:V:0", "-vf", f"scale={w}:{h}:force_original_aspect_ratio=decrease,"
             f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p",
             "-c:v", "libx264", "-crf", "18", "-preset", "fast"]
    if audio:
        audio_input = "0:a:0" if info["has_audio"] else "1:a:0"
        args += ["-map", audio_input, "-af", "apad", "-ar", "48000", "-ac", "2",
                 "-c:a", "aac", "-b:a", "192k", "-shortest"]
    else:
        args += ["-an"]
    run(binary, [*args, "-map_metadata", "-1", str(dest)])


def join(binary, source, segment, direction, dest):
    if source.samefile(segment):
        raise ValueError("原片和新增片段应为两个独立文件")
    original, extra = inspect(binary, source), inspect(binary, segment)
    w, h = original["width"], original["height"]
    size = (w + w % 2, h + h % 2)
    entries = [(source, original), (segment, extra)]
    if direction == "before":
        entries.reverse()
    audio = original["has_audio"] or extra["has_audio"]
    for i, (path, info) in enumerate(entries):
        normalize(binary, path, info, size, audio, dest.parent / f"part{i}.mp4")
    manifest = dest.parent / "parts.txt"
    manifest.write_text("file 'part0.mp4'\nfile 'part1.mp4'\n", encoding="ascii")
    run(binary, ["-f", "concat", "-safe", "1", "-i", str(manifest), "-c", "copy", "-movflags", "+faststart", str(dest)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("inspect", "edge", "join"):
        sub = commands.add_parser(name)
        sub.add_argument("--source", required=True, type=Path)
        if name != "inspect":
            sub.add_argument("--direction", choices=("before", "after"), required=True)
            sub.add_argument("--out", required=True, type=Path)
        if name == "join":
            sub.add_argument("--segment", required=True, type=Path)
    args = parser.parse_args()
    binary = shutil.which(os.getenv("FFMPEG_BIN") or "ffmpeg")
    if not binary:
        raise ValueError("此本地步骤需要 FFmpeg。可用 FFMPEG_BIN 指定可执行文件，或用宿主剪辑工具执行。")
    if args.action == "inspect":
        result = inspect(binary, args.source)
    else:
        target = args.out.resolve()
        suffix = ".png" if args.action == "edge" else ".mp4"
        if target.suffix.lower() != suffix:
            raise ValueError("输出扩展名须为 " + suffix)
        if target.exists():
            raise ValueError("输出文件已存在，请复用或为新版本另选文件名")
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
            stage = Path(tmp) / ("result" + suffix)
            if args.action == "edge":
                boundary(binary, args.source, args.direction, stage)
            else:
                join(binary, args.source, args.segment, args.direction, stage)
            os.link(stage, target)
        result = {"file": str(target), "direction": args.direction}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError) as exc:
        sys.exit(str(exc))
