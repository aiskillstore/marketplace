"""从成片提取首尾与过程帧，生成两组原图对照以及可核实的媒体信息。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def binary(name):
    path = shutil.which(os.getenv(name.upper() + "_BIN") or name)
    if not path:
        raise ValueError(f"未找到 {name}，请加入 PATH 或设置 {name.upper()}_BIN")
    return path


def run(cmd):
    r = subprocess.run(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode or r.stderr.strip():
        raise ValueError(r.stderr.decode("utf-8", "replace")[-1000:] or "媒体解码出错")
    return r.stdout


def probe(path, *args):
    out = run([binary("ffprobe"), "-v", "error", "-protocol_whitelist", "file,pipe",
               *args, "-of", "json", str(path)])
    return json.loads(out)


def comparison(pairs, dest):
    try:
        from PIL import Image, ImageDraw, ImageOps
    except ImportError as exc:
        raise ValueError("生成对照图需要 Pillow") from exc
    sheet = Image.new("RGB", (960, 622), "#222222")
    draw = ImageDraw.Draw(sheet)
    for row, (role, reference, actual) in enumerate(pairs):
        for col, (kind, file) in enumerate((("Approved", reference), ("Video", actual))):
            with Image.open(file) as raw:
                im = ImageOps.exif_transpose(raw).convert("RGBA")
                im.thumbnail((464, 277))
                x, y = col * 480, row * 311
                sheet.paste(im, (x + (480 - im.width) // 2, y + 25 + (277 - im.height) // 2), im)
                draw.text((x + 8, y + 7), f"{role} / {kind}", fill="white")
    sheet.save(dest)


def extract(args, dest):
    video = args.video.resolve(strict=True)
    expected = None
    plan = None
    if args.state:
        state = json.loads(args.state.read_text(encoding="utf-8"))
        refs = {entry["type"]: entry["sha256"] for entry in state["endpoints"]}
        for role, path in (("first_frame", args.first), ("last_frame", args.last)):
            if hashlib.sha256(path.read_bytes()).hexdigest() != refs[role]:
                raise ValueError(f"{role} 已与生成时的定稿图不同，请找回原文件")
        expected = state["settings"]["duration"]
        plan = state.get("plan")
    info = probe(video, "-show_format", "-show_streams")
    frames = probe(video, "-select_streams", "V:0", "-show_frames",
                   "-show_entries", "frame=best_effort_timestamp_time")["frames"]
    if not frames:
        raise ValueError("成片没有可解码画面")
    last = len(frames) - 1
    indices = sorted({round(last * p / 4) for p in range(5)})
    selector = "+".join(f"eq(n\\,{i})" for i in indices)
    run([binary("ffmpeg"), "-nostdin", "-v", "error", "-xerror", "-protocol_whitelist", "file,pipe",
         "-i", str(video), "-map", "0:V:0", "-vf", "select=" + selector, "-vsync", "0",
         "-start_number", "1", str(dest / "sample-%d.png")])
    samples = []
    for counter, idx in enumerate(indices, 1):
        file = dest / f"sample-{counter}.png"
        if not file.is_file():
            raise ValueError("成片解码与帧索引不一致，无法核实边界帧")
        samples.append({"frame_index": idx, "pts_seconds": frames[idx].get("best_effort_timestamp_time"),
                        "file": file.name})
    if (dest / f"sample-{len(samples) + 1}.png").exists():
        raise ValueError("成片输出帧数与取样计划不一致")
    comparison([("START", args.first, dest / samples[0]["file"]),
                ("END", args.last, dest / samples[-1]["file"])], dest / "endpoints.jpg")
    streams = info["streams"]
    stream = next(s for s in streams if s["codec_type"] == "video" and not s["disposition"]["attached_pic"])
    evidence = {"video": str(video), "decoded_video_frames": len(frames), "expected_seconds": expected,
                "video_seconds": stream.get("duration"), "container_seconds": info["format"].get("duration"),
                "encoded_size": [stream["width"], stream["height"]],
                "audio_streams": [s.get("codec_name") for s in streams if s["codec_type"] == "audio"],
                "samples": samples, "comparison": "endpoints.jpg",
                "approved_plan": plan,
                "check_results": [{"criterion": text, "status": "未核验", "observation": ""}
                                  for text in (plan["checks"] if plan else [])],
                "visual_review": "待看图及连续播放", "audio_review": "待试听或核实无音轨"}
    (dest / "evidence.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    return evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("video", "first", "last", "out"):
        parser.add_argument("--" + arg, required=True, type=Path)
    parser.add_argument("--state", type=Path, help="用本次提交记录核对定稿图和目标时长")
    args = parser.parse_args()
    dest = args.out.resolve()
    if dest.exists():
        raise ValueError("证据目录已存在，请复用或另选新目录")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        stage = Path(tmp) / "evidence"
        stage.mkdir()
        result = extract(args, stage)
        stage.rename(dest)
    print(json.dumps({"directory": str(dest), **result}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError) as exc:
        sys.exit(str(exc))
