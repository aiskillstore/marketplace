"""Inspect the approved narration and mux exactly that audio into a local MP4."""
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile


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


def doctor():
    executables = {name: tool(name) for name in ("ffmpeg", "ffprobe")}
    with tempfile.TemporaryDirectory() as directory:
        output = Path(directory) / "media-probe.mp4"
        run([executables["ffmpeg"], "-nostdin", "-v", "error", "-f", "lavfi", "-i",
             "color=c=black:s=64x64:r=30", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
             "-t", "0.2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(output)])
        for kind in ("video", "audio"):
            duration(info(output, kind))
    return dict(executables, local_media_probe="passed", cloud_generation_tested=False)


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
    return seconds, max(3, math.ceil(seconds))


def check_aspect(stream, aspect="16:9"):
    width, height = stream["width"], stream["height"]
    sar = stream.get("sample_aspect_ratio", "1:1").split(":")
    if len(sar) == 2 and all(x.isdigit() and int(x) > 0 for x in sar):
        width *= int(sar[0]) / int(sar[1])
    rotation = next((x["rotation"] for x in stream.get("side_data_list", []) if "rotation" in x), 0)
    if int(rotation) % 180:
        width, height = height, width
    a, b = map(int, aspect.split(":"))
    if not math.isclose(width / height, a / b, rel_tol=0.01):
        raise ValueError(f"图片或视频画幅不符合 {aspect}，请先确认裁切或补边方案")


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


def srt_time(seconds):
    ms = round(seconds * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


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
