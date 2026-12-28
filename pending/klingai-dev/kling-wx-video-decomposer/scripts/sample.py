"""Extract timestamped video samples for inspection by the host agent."""
import argparse
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


def run(ffmpeg, video, before=(), after=()):
    return subprocess.run(
        [ffmpeg, "-nostdin", "-hide_banner", "-protocol_whitelist", "file,pipe",
         *before, "-i", str(video), *after],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        encoding="utf-8", errors="replace", check=False,
    )


def sample(args):
    video = args.video.resolve(strict=True)
    if not video.is_file():
        raise ValueError("请输入本地视频文件。")
    ffmpeg = shutil.which(os.getenv("FFMPEG_BIN") or "ffmpeg")
    if not ffmpeg:
        raise ValueError("抽帧需要 FFmpeg。可用 FFMPEG_BIN 指定已有的可执行文件，或使用宿主直接读取视频。")
    info = run(ffmpeg, video).stderr
    duration = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", info)
    if not duration or not re.search(r"Stream #[^\n]*: Video:", info):
        raise ValueError("无法识别视频轨或时长；请提供可播放的视频导出文件。")
    h, m, s = map(float, duration.groups())
    seconds = h * 3600 + m * 60 + s
    if seconds <= 0:
        raise ValueError("视频时长应大于零。")
    if args.at:
        times = sorted(set(args.at))
        if any(not math.isfinite(t) or not 0 <= t < seconds for t in times):
            raise ValueError("采样秒数必须在视频时长内。")
    else:
        early = [t for t in (0, 0.5, 1.5, 3) if t < seconds]
        later = [seconds * (i + 0.5) / 8 for i in range(8)]
        times = sorted(set(round(t, 3) for t in early + later if round(t, 3) < seconds))
    dest = args.out.resolve()
    if dest.exists():
        raise ValueError("抽帧目录已存在，请复用其中的证据或选择新目录。")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp) / "evidence"
        stage.mkdir()
        frames = []
        missed = []
        for idx, t in enumerate(times):
            name = f"frame-{idx + 1:03d}.jpg"
            image = stage / name
            result = run(ffmpeg, video, ["-v", "error", "-ss", str(t)], ["-map", "0:V:0",
                         "-frames:v", "1", "-vf", "scale='min(960,iw)':-2", "-q:v", "3", str(image)])
            if result.returncode:
                raise ValueError(f"{t:g}s 处解码失败。")
            if image.is_file() and image.stat().st_size:
                frames.append({"requested_s": t, "file": name})
            else:
                missed.append(t)
        if not frames:
            raise ValueError("选定时间点未解码出画面，请用 --at 0 指定一个更早的时间点。")
        audio = None
        if args.audio and re.search(r"Stream #[^\n]*: Audio:", info):
            audio = "audio.wav"
            result = run(ffmpeg, video, ["-v", "error"], ["-map", "0:a:0", "-vn",
                         "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(stage / audio)])
            if result.returncode:
                raise ValueError("音轨导出失败，可单独重试仅抽帧。")
        meta = {"source": video.name, "duration_s": seconds, "frames": frames,
                "missed_s": missed, "audio_file": audio}
        (stage / "evidence.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
        stage.rename(dest)
    return dest / "evidence.json"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="新的项目输出目录")
    parser.add_argument("--at", type=float, nargs="+", help="补看指定秒数，可带小数")
    parser.add_argument("--audio", action="store_true", help="有音轨时一并导出单声道 WAV")
    try:
        print(sample(parser.parse_args()))
    except (OSError, ValueError) as exc:
        sys.exit(str(exc))
