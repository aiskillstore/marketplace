"""Process local still or video material in a project. Discard all video audio."""

from PIL import Image
import subprocess
import json


def resolve(root, name):
    p = (root / name).resolve()
    if not p.is_relative_to(root.resolve()) or not p.is_file():
        raise ValueError(
            f"Missing or external asset {name}. Keep project files under the brief directory."
        )
    return p


def prepare(path, frames, out, stills_only=False):
    if not path.is_file():
        raise ValueError(f"Missing asset {path.name}")
    if path.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp"):
        with Image.open(path) as im:
            if im.width * im.height > 32000000 or getattr(im, "is_animated", False):
                raise ValueError("Use one still image under 32 megapixels")
            if im.getexif().get(274, 1) != 1:
                raise ValueError("Apply EXIF orientation before supplying the image")
            im.load()
        return {"kind": "image", "file": str(path)}
    if stills_only or path.suffix.lower() not in (".mp4", ".mov", ".webm"):
        raise ValueError(
            f"Expected a PNG, JPG or WebP still, or MP4/MOV/WebM in a video slot: {path.name}"
        )
    out.mkdir(parents=True, exist_ok=False)
    common = [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "mov,matroska,webm",
        "-i",
        str(path),
    ]
    info = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                *common,
                "-select_streams",
                "v:0",
                "-show_entries",
                "stream=width,height",
                "-of",
                "json",
            ]
        )
    )["streams"]
    if not info:
        raise ValueError("No picture stream in " + path.name)
    info = info[0]
    if info["width"] * info["height"] > 16000000:
        raise ValueError("Resize large clips before use")
    subprocess.run(
        [
            "ffmpeg",
            "-xerror",
            *common,
            "-map",
            "0:v:0",
            "-an",
            "-sn",
            "-dn",
            "-filter_threads",
            "1",
            "-vf",
            "fps=30,scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,setsar=1",
            "-frames:v",
            str(frames),
            "-q:v",
            "2",
            "-threads",
            "2",
            "-start_number",
            "0",
            str(out / "%04d.jpg"),
        ],
        check=True,
    )
    if not all((out / f"{f:04d}.jpg").is_file() for f in range(frames)):
        raise ValueError(f"{path.name} too short. Need {frames} frames at 30 fps. No automatic loop.")
    return {"kind": "video", "file": str(out)}


def collect(plan, brief, out, visual=None):
    media = {}
    root = brief.parent
    if "logo" in plan["brand"]:
        media["logo"] = prepare(resolve(root, plan["brand"]["logo"]), 1, out, True)
    for shot in plan["shots"]:
        for key in ("media", "after"):
            source = None
            if key in shot:
                source = resolve(root, shot[key])
            elif visual and shot["type"] == "reveal" and key == "media":
                source = visual.resolve()
                visual = None
            if source:
                folder = out / "frames" / shot["id"] / key
                media[str(shot["index"]) + ":" + key] = prepare(
                    source,
                    shot["end"] - shot["start"],
                    folder,
                    shot["type"] in ("focus", "compare", "sample"),
                )
    if visual:
        raise ValueError("Add a reveal shot without media to receive --visual.")
    return media
