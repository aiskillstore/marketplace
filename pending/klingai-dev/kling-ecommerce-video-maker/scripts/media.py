"""Inspect the approved narration and mux exactly that audio into a local MP4."""
import array
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile
import sys
import wave


def file_digest(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as source:
        for block in iter(lambda: source.read(65536), b""):
            digest.update(block)
    return digest.hexdigest()


def tool(name):
    directory = os.environ.get("KLING_FFMPEG_DIR")
    found = shutil.which(str(Path(directory) / name) if directory else name)
    if not found and not directory and platform.system() == "Darwin":
        root = Path.home() / ".klingq-app" / "runtimes" / "media"
        arch = {"arm64": "darwin-arm64", "x86_64": "darwin-x64"}.get(platform.machine())
        if arch:
            runtimes = sorted(root.glob(f"*/{arch}"), key=lambda p: p.stat().st_mtime, reverse=True)
            for runtime in runtimes:
                if all(shutil.which(str(runtime / exe)) for exe in ("ffmpeg", "ffprobe")):
                    return str(runtime / name)
    if not found:
        raise ValueError(f"找不到 {name}。请加入 PATH 或用 KLING_FFMPEG_DIR 指定 ffmpeg 和 ffprobe 所在目录。")
    return found


def run(args):
    p = subprocess.run(args, capture_output=True, text=True)
    if p.returncode:
        raise ValueError(p.stderr.strip()[-800:] or "媒体处理失败")
    return p.stdout


def info(path, kind):
    path = Path(path).resolve(strict=True)
    streams = json.loads(run([tool("ffprobe"), "-v", "error", "-show_streams", "-of", "json", str(path)]))["streams"]
    stream = next((x for x in streams if x.get("codec_type") == kind and
                   not x.get("disposition", {}).get("attached_pic")), None)
    if stream is None:
        raise ValueError(f"{path.name} 缺少 {kind} 轨")
    return stream


def duration(stream):
    try:
        seconds = float(stream["duration"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("无法测量媒体轨时长")
    if not math.isfinite(seconds) or seconds <= 0:
        raise ValueError("媒体轨时长无效")
    return seconds


def timing(audio):
    seconds = duration(info(audio, "audio"))
    if seconds > 15:
        raise ValueError(f"口播实长 {seconds:.3f} 秒，超过本流程 15 秒上限；请缩稿后重新试听")
    return seconds, max(3, math.ceil(seconds))


def vertical(stream):
    width, height = stream["width"], stream["height"]
    sar = stream.get("sample_aspect_ratio", "1:1").split(":")
    if len(sar) == 2 and all(x.isdigit() and int(x) > 0 for x in sar):
        width *= int(sar[0]) / int(sar[1])
    rotation = next((x["rotation"] for x in stream.get("side_data_list", []) if "rotation" in x), 0)
    if int(rotation) % 180:
        width, height = height, width
    if not math.isclose(width / height, 9 / 16, rel_tol=0.01):
        raise ValueError("请先准备 9:16 首帧或竖屏视频。")


def publish(path, writer):
    path = Path(path).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raise FileExistsError(f"输出已存在，请核对或换用文件名：{path}")
    with tempfile.TemporaryDirectory(dir=path.parent) as d:
        temp = Path(d) / path.name
        writer(temp)
        os.link(temp, path)
    return str(path)


def music_bed(audio, output):
    if Path(output).suffix.lower() != ".wav":
        raise ValueError("配乐请使用 .wav 文件名")
    seconds, _ = timing(audio)
    # A gentle four-chord arpeggio, synthesized locally without samples.
    chords = [(60, 64, 67, 71), (57, 60, 64, 67), (53, 57, 60, 64), (55, 59, 62, 65)]
    rate, step = 22050, 0.36

    def render(path):
        samples = array.array("h")
        for i in range(round(seconds * rate)):
            t = i / rate
            beat = int(t / step)
            note = chords[(beat // 8) % len(chords)][beat % 4]
            phase = t - beat * step
            angle = 2 * math.pi * 440 * 2 ** ((note - 69) / 12) * phase
            envelope = min(1, phase / .012, max(0, (step - phase) / .035)) * math.exp(-4 * phase)
            fade = min(1, t / .18, (seconds - t) / .55)
            samples.append(round(7600 * fade * envelope * (math.sin(angle) + .15 * math.sin(2 * angle))))
        if sys.byteorder != "little":
            samples.byteswap()
        with wave.open(str(path), "wb") as sink:
            sink.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            sink.writeframes(samples.tobytes())

    return {"file": publish(output, render), "seconds": seconds, "source": "local_instrumental"}


def mux(video, audio, output, music=None):
    if Path(output).suffix.lower() != ".mp4":
        raise ValueError("成片使用 .mp4 扩展名")
    seconds, target = timing(audio)
    source = info(video, "video")
    vertical(source)
    video_seconds = duration(source)
    if video_seconds + 0.001 < seconds:
        raise ValueError(f"画面 {video_seconds:.3f} 秒短于旁白 {seconds:.3f} 秒，需换用足长画面")
    end = min(video_seconds, target)

    def encode(path):
        args = [tool("ffmpeg"), "-nostdin", "-v", "error", "-i", str(Path(video).resolve()),
                "-i", str(Path(audio).resolve())]
        if music:
            info(music, "audio")
            fade_time = min(.55, seconds / 3)
            mix = (f"[2:a]atrim=duration={seconds:.6f},volume=0.16,"
                   f"afade=t=out:st={seconds-fade_time:.6f}:d={fade_time:.6f}[bed];"
                   "[1:a:0][bed]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97:latency=1,apad[out]")
            args.extend(["-stream_loop", "-1", "-i", str(Path(music).resolve()), "-filter_complex", mix,
                         "-map", "0:v:0", "-map", "[out]"])
        else:
            args.extend(["-map", "0:v:0", "-map", "1:a:0", "-af", "apad"])
        args.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
                     "-t", f"{end:.6f}", "-movflags", "+faststart", str(path)])
        run(args)
        rendered_video = info(path, "video")
        vertical(rendered_video)
        for rendered in (rendered_video, info(path, "audio")):
            if abs(duration(rendered) - end) > 0.1:
                raise ValueError("导出音视频时长未通过校验")

    return {"file": publish(output, encode), "narration_seconds": seconds, "target_seconds": target}


def srt_time(seconds):
    ms = round(seconds * 1000)
    return f"00:00:{ms // 1000:02},{ms % 1000:03}"


def caption(audio, text_path, output, cues_path=None):
    if Path(output).suffix.lower() != ".srt":
        raise ValueError("字幕使用 .srt 扩展名")
    text = " ".join(Path(text_path).read_text(encoding="utf-8-sig").split())
    if not text:
        raise ValueError("字幕文案为空")
    seconds, _ = timing(audio)
    cues = [{"start": 0, "end": seconds, "text": text}]
    if cues_path:
        cues = json.loads(Path(cues_path).read_text(encoding="utf-8-sig"))
        if not isinstance(cues, list) or not cues:
            raise ValueError("逐句时间码须为非空数组")
    blocks, lines = [], []
    previous = 0.0
    for index, cue in enumerate(cues, 1):
        if not isinstance(cue, dict) or not isinstance(cue.get("text"), str):
            raise ValueError(f"第 {index} 条字幕缺少文本")
        line = " ".join(cue["text"].split())
        start, end = float(cue["start"]), float(cue["end"])
        if not (line and previous <= start < end <= seconds + 0.0005
                and round(start * 1000) < round(end * 1000)):
            raise ValueError(f"第 {index} 条字幕的文本、顺序或时间范围无效")
        lines.append(line)
        blocks.append(f"{index}\n{srt_time(start)} --> {srt_time(end)}\n{line}\n")
        previous = end
    if "".join("".join(lines).split()) != "".join(text.split()):
        raise ValueError("逐句字幕与已确认的口播稿不符")
    return {"file": publish(output, lambda p: p.write_text("\n".join(blocks), encoding="utf-8")),
            "timing": "provided_cues" if cues_path else "whole_narration", "count": len(cues)}
