"""LIKLI PC: probe video, sample frames, and measure first audio stream volume.
Standard library only. Outputs stay in a new directory below the session cwd.
This does not detect shots, lip-sync delay, LUFS or silence percentage.
"""
import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


class ReviewError(Exception):
    def __init__(self, code, message):
        self.code, self.message = code, message


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise ReviewError("BAD_ARGS", message)


def binary(name, env_key):
    value = os.environ.get(env_key) or shutil.which(name)
    if not value or not Path(value).is_file():
        raise ReviewError("FFMPEG_NOT_FOUND", "Prepare LIKLI media runtime: " + name)
    return value


def run(args, timeout=60):
    return subprocess.run(args, capture_output=True, text=True,
                          encoding="utf-8", errors="replace", timeout=timeout)


def positive(value):
    try:
        number = float(value)
        return number if math.isfinite(number) and number > 0 else None
    except (ValueError, TypeError):
        return None


def probe(video, ffprobe):
    result = run([ffprobe, "-v", "error", "-show_format", "-show_streams",
                  "-of", "json", str(video)])
    if result.returncode:
        raise ReviewError("PROBE_FAILED", "Cannot decode video metadata")
    info = json.loads(result.stdout)
    streams = info.get("streams", [])
    visual = next((s for s in streams if s.get("codec_type") == "video"
                   and not s.get("disposition", {}).get("attached_pic")), None)
    if visual is None:
        raise ReviewError("NO_VIDEO_STREAM", "Input has no video stream")
    audio = [s for s in streams if s.get("codec_type") == "audio"]
    fmt = info.get("format", {})
    duration = positive(visual.get("duration")) or positive(fmt.get("duration"))
    if duration is None:
        raise ReviewError("ZERO_DURATION", "No finite positive video duration")
    fps = None
    try:
        num, den = str(visual.get("avg_frame_rate", "0/0")).split("/")
        fps = positive(float(num) / float(den))
    except (ValueError, ZeroDivisionError):
        pass
    return {"duration_sec": duration, "width": visual.get("width"),
            "height": visual.get("height"), "fps": fps,
            "video_stream_index": visual["index"],
            "video_codec": visual.get("codec_name"),
            "container": fmt.get("format_name"), "size_bytes": video.stat().st_size,
            "has_audio": bool(audio), "audio_stream_count": len(audio),
            "audio_codec": audio[0].get("codec_name") if audio else None}


def persist(path, data):
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2,
                               allow_nan=False), encoding="utf-8")
    temp.replace(path)


def measure_audio(video, ffmpeg, has_audio):
    if not has_audio:
        return {"status": "no_audio", "has_audio": False}
    try:
        result = run([ffmpeg, "-nostdin", "-hide_banner", "-i", str(video),
                      "-map", "0:a:0", "-vn", "-af", "volumedetect",
                      "-f", "null", "-"], timeout=300)
    except subprocess.TimeoutExpired:
        return {"status": "unmeasured", "has_audio": True, "reason": "AUDIO_TIMEOUT"}
    if result.returncode:
        return {"status": "unmeasured", "has_audio": True, "reason": "AUDIO_FAILED"}
    output = {"status": "measured", "has_audio": True,
              "stream": "0:a:0", "unit": "dBFS", "method": "volumedetect"}
    for key in ["mean_volume", "max_volume"]:
        match = re.search(r"\b" + key + r":\s*(-?inf|[-+]?\d+(?:\.\d+)?)\s*dB",
                          result.stderr, re.I)
        value = float(match.group(1)) if match else None
        output[key + "_db"] = value if value is not None and math.isfinite(value) else None
        if value is None or not math.isfinite(value):
            output["status"] = "partial"
            output[key + "_note"] = "unavailable_or_nonfinite"
    return output


def main():
    parser = Parser(description=__doc__)
    parser.add_argument("--video", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--max-frames", type=int, default=24)
    args = parser.parse_args()
    if not 3 <= args.max_frames <= 200:
        raise ReviewError("BAD_ARGS", "max-frames must be between 3 and 200 per run")
    video = Path(args.video).expanduser().resolve()
    if not video.is_file():
        raise ReviewError("FILE_NOT_FOUND", "Provide an accessible local video file")
    if not os.access(video, os.R_OK):
        raise ReviewError("PERMISSION_DENIED", "Video is not readable")
    workspace = Path.cwd().resolve()
    output = Path(args.out_dir)
    if output.is_absolute() or ".." in output.parts:
        raise ReviewError("BAD_OUTPUT_PATH", "Use a relative session output directory")
    output = (workspace / output).resolve()
    if workspace not in output.parents:
        raise ReviewError("BAD_OUTPUT_PATH", "Output must remain inside session workspace")
    if output.exists():
        raise ReviewError("OUTPUT_EXISTS", "Choose a new output directory for this review")
    ffmpeg = binary("ffmpeg", "FFMPEG_BIN")
    ffprobe = binary("ffprobe", "FFPROBE_BIN")
    metadata = probe(video, ffprobe)
    output.mkdir(parents=True, exist_ok=False)
    manifest = output / "analysis.json"
    duration = metadata["duration_sec"]
    last = max(0.0, duration - min(0.1, duration / 2))
    data = {"input_video": str(video), "video": metadata, "frames": [],
            "requested_frame_count": args.max_frames, "frame_count": 0,
            "failed_samples": [], "complete": False,
            "sampling": "uniform_seek_targets_including_start_and_near_end",
            "timestamp_note": "Seek targets, not verified frame presentation timestamps",
            "audio": {"status": "pending"}, "manifest_path": str(manifest)}
    persist(manifest, data)
    for index in range(args.max_frames):
        timestamp = last * index / (args.max_frames - 1)
        frame = output / ("frame_%03d.jpg" % (index + 1))
        failure = None
        try:
            result = run([ffmpeg, "-nostdin", "-y", "-v", "error", "-ss", str(timestamp),
                          "-i", str(video), "-map", "0:%s" % metadata["video_stream_index"],
                          "-frames:v", "1", "-vf",
                          "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))'",
                          str(frame)])
            if result.returncode or not frame.exists() or frame.stat().st_size == 0:
                failure = "DECODE_FAILED"
        except subprocess.TimeoutExpired:
            failure = "EXTRACT_TIMEOUT"
        if failure:
            data["failed_samples"].append({"index": index + 1,
                                           "seek_time_sec": timestamp, "reason": failure})
        else:
            data["frames"].append({"index": index + 1, "path": str(frame),
                                    "seek_time_sec": timestamp})
        data["frame_count"] = len(data["frames"])
        persist(manifest, data)
    if not data["frames"]:
        raise ReviewError("EXTRACT_FAILED", "No frames decoded; see analysis.json")
    data["audio"] = measure_audio(video, ffmpeg, metadata["has_audio"])
    data["complete"] = not data["failed_samples"] and data["audio"]["status"] in ["measured", "no_audio"]
    persist(manifest, data)
    return {"ok": True, "data": data}


if __name__ == "__main__":
    try:
        response = main()
    except ReviewError as error:
        response = {"ok": False, "error": error.code, "msg": error.message}
    except PermissionError:
        response = {"ok": False, "error": "PERMISSION_DENIED", "msg": "Cannot access input or output"}
    except subprocess.TimeoutExpired:
        response = {"ok": False, "error": "PROBE_TIMEOUT", "msg": "Media probe timed out"}
    except (OSError, ValueError, KeyError) as error:
        response = {"ok": False, "error": "PROCESS_FAILED", "msg": str(error)[:250]}
    print(json.dumps(response, ensure_ascii=False, allow_nan=False))
    sys.exit(0 if response["ok"] else 1)
