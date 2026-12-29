"""Contact sheet from preflight artwork or actual decoded MP4 frames."""

from pathlib import Path
from PIL import Image, ImageFont, ImageDraw
import io, math, subprocess


def preview_frame(shot):
    start, stop = shot["start"], shot["end"]
    marker = start + round((stop - start) * 0.70)
    if "click" in shot["at"]:
        marker = shot["at"]["click"] + 10
    if shot["type"] in ("sample", "result", "code", "terminal") or "palette" in shot:
        marker = max(marker, max(shot["at"].values()) + 10)
    return min(stop - 1, marker)


def make(plan, frames, path, fetch):
    portrait = plan["brand"].get("portrait")
    w, h = (360, 640) if portrait else (640, 360)
    cols = min(3, len(frames))
    canvas = Image.new(
        "RGB", (cols * (w + 24) + 24, math.ceil(len(frames) / cols) * (h + 80) + 20), "#101119"
    )
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype(str(Path(__file__).resolve().parents[1] / "assets/mono.ttf"), 20)
    for i, f in enumerate(frames):
        im = fetch(f)
        if not isinstance(im, Image.Image):
            im = Image.open(io.BytesIO(bytes(im.encodeToData())))
        x, y = 24 + (i % cols) * (w + 24), 20 + i // cols * (h + 80)
        scene = plan["shots"][i]
        canvas.paste(im.resize((w, h), Image.Resampling.LANCZOS), (x, y))
        draw.text(
            (x + 3, y + h + 12),
            f"{i + 1:02}   {scene['start'] / 30:05.2f}s    {(scene.get('layout') or scene['type']).upper()}",
            fill="#F5F2E8",
            font=font,
        )
    canvas.save(path)


def decoded(plan, movie, out):
    frames = [preview_frame(s) for s in plan["shots"]]
    w, h = (360, 640) if plan["brand"].get("portrait") else (640, 360)
    select = "+".join("eq(n\\,%d)" % f for f in frames)
    data = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-i",
            str(movie),
            "-an",
            "-filter_threads",
            "1",
            "-vf",
            f"select={select},scale={w}:{h}:flags=lanczos",
            "-vsync",
            "0",
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-",
        ]
    )
    size = w * h * 3
    if len(data) != size * len(frames):
        raise ValueError("Could not decode storyboard")

    def frame(f):
        offset = frames.index(f) * size
        return Image.frombytes("RGB", (w, h), data[offset : offset + size])

    make(plan, frames, out, frame)
