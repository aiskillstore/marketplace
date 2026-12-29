"""Inspect the approved narration and mux exactly that audio into a local MP4."""
import json
import math
import os
from pathlib import Path
import platform
import shutil
import subprocess
import tempfile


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
        raise ValueError("请先准备 9:16 商品首帧或竖屏视频。")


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


def mux(video, audio, output):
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
        run([tool("ffmpeg"), "-nostdin", "-v", "error", "-i", str(Path(video).resolve()),
             "-i", str(Path(audio).resolve()), "-map", "0:v:0", "-map", "1:a:0",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
             "-af", "apad", "-t", f"{end:.6f}", "-movflags", "+faststart", str(path)])
        rendered_video = info(path, "video")
        vertical(rendered_video)
        for rendered in (rendered_video, info(path, "audio")):
            if abs(duration(rendered) - end) > 0.1:
                raise ValueError("导出音视频时长未通过校验")

    return {"file": publish(output, encode), "narration_seconds": seconds, "target_seconds": target}


def caption(audio, text_path, output):
    if Path(output).suffix.lower() != ".srt":
        raise ValueError("字幕使用 .srt 扩展名")
    text = " ".join(Path(text_path).read_text(encoding="utf-8-sig").split())
    if not text:
        raise ValueError("字幕文案为空")
    seconds, _ = timing(audio)
    ms = round(seconds * 1000)
    end = f"00:00:{ms // 1000:02},{ms % 1000:03}"
    return {"file": publish(output, lambda p: p.write_text(
        f"1\n00:00:00,000 --> {end}\n{text}\n", encoding="utf-8")), "timing": "whole_narration"}
