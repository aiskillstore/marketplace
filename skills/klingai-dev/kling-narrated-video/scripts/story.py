"""Multi-scene narrated stories: visual approvals, Kling B API and local assembly."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

import account
import engine
import jobs
import media


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def load(path):
    path = Path(path).resolve(strict=True)
    doc = json.loads(path.read_text(encoding="utf-8-sig"))
    if doc.get("aspect_ratio") not in ("16:9", "9:16", "1:1"):
        raise ValueError("项目 aspect_ratio 须为 16:9、9:16 或 1:1")
    if doc.get("mode") not in ("dynamic", "stills"):
        raise ValueError("项目 mode 须为 dynamic 或 stills")
    for key in ("subjects", "shots"):
        rows = doc.get(key)
        if not isinstance(rows, list) or not rows:
            raise ValueError(f"{key} 须为非空数组；抽象图解也需一张视觉样图")
        ids = [x.get("id") for x in rows]
        if not all(isinstance(i, str) and i.strip() for i in ids) or len(set(ids)) != len(ids):
            raise ValueError(f"{key} 中的 id 无效或重复")
    subjects = {s["id"] for s in doc["subjects"]}
    for shot in doc["shots"]:
        if not shot.get("subjects") or any(i not in subjects for i in shot["subjects"]):
            raise ValueError(f"镜头 {shot['id']} 需引用已声明主体或图解样式")
    return path, doc


def local(root, value):
    return (root / value).resolve(strict=True)


def image_record(root, value, aspect=None):
    p = local(root, value)
    engine.local_image(p)
    if aspect:
        media.check_aspect(media.info(p, "video"), aspect)
    return {"file": str(p), "sha256": media.file_digest(p)}


def appearance(root, doc, ids=None):
    return [{"id": s["id"], "features": s["features"], **image_record(root, s["file"])}
            for s in doc["subjects"] if ids is None or s["id"] in ids]


def approval_file(path):
    return path.with_name(path.stem + ".approvals.json")


def approvals(path):
    p = approval_file(path)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"appearance": {}, "frames": {}}


def checked_appearance(path, doc, shot=None):
    rows = appearance(path.parent, doc, shot["subjects"] if shot else None)
    saved = approvals(path)["appearance"]
    for row in rows:
        if saved.get(row["id"], {}).get("fingerprint") != digest(row):
            raise ValueError(f"主体 {row['id']} 外观尚未确认或已变更，先展示真实图片并取得确认")
    return rows


def shot_record(path, doc, shot):
    refs = checked_appearance(path, doc, shot)
    record = {"id": shot["id"], "aspect_ratio": doc["aspect_ratio"], "mode": doc["mode"],
              "subjects": refs, "frame": image_record(path.parent, shot["frame"], doc["aspect_ratio"]),
              "motion": engine.text_file(local(path.parent, shot["prompt_file"]))}
    if shot.get("end_frame"):
        record["end_frame"] = image_record(path.parent, shot["end_frame"], doc["aspect_ratio"])
    return record


def checked_frame(path, doc, shot):
    row = shot_record(path, doc, shot)
    if approvals(path)["frames"].get(shot["id"], {}).get("fingerprint") != digest(row):
        raise ValueError(f"镜头 {shot['id']} 关键帧或画面方案尚未确认或已变更")
    return row


def selected(doc, shot_id):
    shot = next((s for s in doc["shots"] if s["id"] == shot_id), None)
    if shot is None:
        raise ValueError("项目中不存在该镜头")
    return shot


def approve(args):
    path, doc = load(args.project)
    if not args.evidence.strip():
        raise ValueError("记录用户实际确认的原话或消息定位，不可代用户确认")
    target = approval_file(path)
    with jobs.state_lock(target):
        saved = approvals(path)
        if args.stage == "appearance":
            rows = appearance(path.parent, doc)
        else:
            rows = [shot_record(path, doc, s) for s in doc["shots"]
                    if not args.shots or s["id"] in args.shots]
            if args.shots and set(args.shots) != {r["id"] for r in rows}:
                raise ValueError("包含未知镜头编号")
        for row in rows:
            saved[args.stage][row["id"]] = {"fingerprint": digest(row), "evidence": args.evidence}
        jobs.save(target, saved)
    return {"approved": [r["id"] for r in rows], "stage": args.stage, "file": str(target), "submitted": False}


def generate(args):
    if args.action == "image":
        args.photos = args.references or []
        if args.kind == "keyframe":
            if not args.project or not args.shot:
                raise ValueError("关键帧生成需 --project 和 --shot，先完成主体外观确认")
            path, doc = load(args.project)
            shot = selected(doc, args.shot)
            refs = checked_appearance(path, doc, shot)
            args.photos = [r["file"] for r in refs] + args.photos
            args.aspect_ratio = doc["aspect_ratio"]
            args.visual_approval = digest(refs)
        return engine.generation(args)
    if args.action == "video":
        path, doc = load(args.project)
        if doc["mode"] != "dynamic":
            raise ValueError("静帧故事直接 assemble，不提交动态视频任务")
        shot = selected(doc, args.shot)
        visual = checked_frame(path, doc, shot)
        args.visual_approval = digest(visual)
        args.frame = visual["frame"]["file"]
        args.end_frame = visual.get("end_frame", {}).get("file")
        args.audio = str(local(path.parent, shot["audio"]))
        args.prompt_file = str(local(path.parent, shot["prompt_file"]))
        args.aspect_ratio = doc["aspect_ratio"]
        result = engine.generation(args)
        return result
    return engine.generation(args)


def assemble(args):
    path, doc = load(args.project)
    root, ratio = path.parent, doc["aspect_ratio"]
    width, height = {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (1080, 1080)}[ratio]
    rows, timeline, offset = [], [], 0.0
    for shot in doc["shots"]:
        visual = checked_frame(path, doc, shot)
        audio = local(root, shot["audio"])
        seconds = media.duration(media.info(audio, "audio"))
        if doc["mode"] == "dynamic":
            video = local(root, shot["video"])
            stream = media.info(video, "video")
            media.check_aspect(stream, ratio)
            if media.duration(stream) + .001 < seconds:
                raise ValueError(f"镜头 {shot['id']} 画面短于旁白，不能截断语音或自动补停帧")
            receipt = json.loads(local(root, shot["video_state"]).read_text())
            if (receipt.get("visual_fingerprint") != digest(visual)
                    or receipt.get("audio_sha256") != media.file_digest(audio)
                    or receipt.get("local_sha256") != media.file_digest(video)):
                raise ValueError(f"镜头 {shot['id']} 与批准生成的素材不一致，先核对版本")
        else:
            video = Path(visual["frame"]["file"])
        # Match the actual video frame grid; at most one frame of quiet tail per shot.
        segment_seconds = math.ceil(seconds * 30) / 30
        rows.append((video, audio, segment_seconds))
        timeline.append({"id": shot["id"], "start": offset, "end": offset + segment_seconds,
                         "narration_seconds": seconds})
        offset += segment_seconds
    if not str(args.output).lower().endswith(".mp4"):
        raise ValueError("成片扩展名须为 .mp4")

    def render(out):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            parts = []
            for i, (visual, audio, seconds) in enumerate(rows):
                part = tmp / f"part-{i:04}.mp4"
                cmd = [media.tool("ffmpeg"), "-nostdin", "-v", "error"]
                if doc["mode"] == "stills":
                    cmd += ["-loop", "1", "-framerate", "30"]
                cmd += ["-i", str(visual), "-i", str(audio), "-map", "0:v:0", "-map", "1:a:0",
                        "-vf", f"scale={width}:{height},setsar=1,fps=30", "-af", "apad",
                        "-t", f"{seconds:.6f}", "-c:v", "libx264", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-ar", "48000", "-ac", "2", str(part)]
                media.run(cmd)
                parts.append(part)
            listing = tmp / "segments.txt"
            listing.write_text("".join(f"file '{p.name}'\n" for p in parts))
            joined = tmp / "joined.mp4"
            media.run([media.tool("ffmpeg"), "-nostdin", "-v", "error", "-f", "concat", "-safe", "1",
                       "-i", str(listing), "-c", "copy", "-movflags", "+faststart", str(joined)])
            if args.music:
                music = Path(args.music).resolve(strict=True)
                media.info(music, "audio")
                media.run([media.tool("ffmpeg"), "-nostdin", "-v", "error", "-i", str(joined),
                           "-stream_loop", "-1", "-i", str(music), "-filter_complex",
                           f"[1:a]volume=0.16,afade=t=out:st={max(0,offset-.55)}:d=0.55[m];"
                           "[0:a][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.97:latency=1[a]",
                           "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-t", str(offset),
                           "-movflags", "+faststart", str(out)])
            else:
                shutil.copyfile(joined, out)
            for kind in ("video", "audio"):
                if abs(media.duration(media.info(out, kind)) - offset) > .12:
                    raise ValueError("成片实测时长未通过验收，请核对片段衔接")
    output = media.publish(args.output, render)
    return {"file": output, "mode": doc["mode"], "shots": timeline,
            "timeline_basis": "frame_grid_edit_plan; verify final audio for precise subtitles",
            "seconds": offset, "measured_video_seconds": media.duration(media.info(output, "video")),
            "measured_audio_seconds": media.duration(media.info(output, "audio")),
            "resolution": f"{width}x{height}", "submitted": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name in ("doctor", "auth", "bind"):
        commands.add_parser(name)
    cmd = commands.add_parser("approve", help="仅在用户看图并明确确认后记录，不能替代用户授权")
    cmd.add_argument("--project", required=True)
    cmd.add_argument("--stage", choices=("appearance", "frames"), required=True)
    cmd.add_argument("--shots", nargs="+")
    cmd.add_argument("--evidence", required=True)
    for name in engine.ROUTES:
        cmd = commands.add_parser(name)
        cmd.add_argument("--state", required=True)
        mode = cmd.add_mutually_exclusive_group()
        mode.add_argument("--dry-run", action="store_true")
        mode.add_argument("--submit-approved", metavar="REVIEW_ID")
        cmd.add_argument("--estimate", help="适用报价、输入参考费用与来源；计入确认单")
        if name == "tts":
            cmd.add_argument("--text-file", required=True)
            cmd.add_argument("--voice-id", required=True)
            cmd.add_argument("--language", choices=("zh", "en"), default="zh")
            cmd.add_argument("--speed", type=float, default=1)
        elif name == "image":
            cmd.add_argument("--kind", choices=("appearance", "keyframe"), required=True)
            cmd.add_argument("--prompt-file", required=True)
            cmd.add_argument("--references", nargs="*")
            cmd.add_argument("--aspect-ratio", choices=("16:9", "9:16", "1:1"), default="16:9")
            cmd.add_argument("--project")
            cmd.add_argument("--shot")
        else:
            cmd.add_argument("--project", required=True)
            cmd.add_argument("--shot", required=True)
            cmd.add_argument("--resolution", choices=("720p", "1080p"), default="1080p")
    cmd = commands.add_parser("collect")
    cmd.add_argument("--state", required=True)
    cmd.add_argument("--output")
    cmd.add_argument("--wait", type=int, default=0)
    cmd.add_argument("--task-id")
    cmd = commands.add_parser("assemble")
    cmd.add_argument("--project", required=True)
    cmd.add_argument("--output", required=True)
    cmd.add_argument("--music", help="用户需要时混入已获授权的本地音乐")
    cmd = commands.add_parser("measure")
    cmd.add_argument("--audio", required=True)
    cmd = commands.add_parser("srt")
    cmd.add_argument("--audio", required=True)
    cmd.add_argument("--text-file", required=True)
    cmd.add_argument("--output", required=True)
    cmd.add_argument("--cues")
    args = parser.parse_args()
    if args.action == "doctor":
        result = {**media.doctor(), "region": account.region(), "user_agent": account.user_agent()}
    elif args.action == "auth":
        key, source = account.key_and_source()
        result = {"source": source, "region": account.region(), **account.credential_check(account.region(), key)}
    elif args.action == "bind":
        node = shutil.which("node")
        if not node:
            raise ValueError("账号绑定需要 Node.js 18+")
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name("bind.mjs")), account.region()]))
    elif args.action == "approve":
        result = approve(args)
    elif args.action == "assemble":
        result = assemble(args)
    elif args.action == "collect":
        result = engine.collect(args)
    elif args.action == "measure":
        result = {"narration_seconds": media.duration(media.info(args.audio, "audio"))}
    elif args.action == "srt":
        result = media.caption(args.audio, args.text_file, args.output, args.cues)
    else:
        result = generate(args)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, TypeError) as exc:
        sys.exit(str(exc))
