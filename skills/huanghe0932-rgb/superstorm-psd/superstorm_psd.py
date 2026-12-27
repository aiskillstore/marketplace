"""Build layered PSD files from local templates. All coordinates are in pixels."""
from __future__ import annotations

import argparse
import json
import logging
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path, PureWindowsPath

import numpy as np
import photoshopapi as ps
from PIL import Image, ImageDraw, ImageFont, ImageOps
from psd_tools import PSDImage
from psd_tools.constants import ChannelID, Compression, Tag
from psd_tools.psd.layer_and_mask import ChannelData, ChannelInfo

__version__ = "0.1.0"
VAR = re.compile(r"\$\{([A-Za-z_][A-Za-z_0-9]*)\}")
MAX_PIXELS = 18_000_000


def _load(file):
    path = Path(file)
    if path.stat().st_size > 2_000_000:
        raise ValueError("JSON file exceeds 2 MB")
    return json.loads(path.read_text(encoding="utf-8-sig"))


def _integer(value, field, minimum=1, maximum=8192):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError(f"{field} must be an integer in [{minimum}, {maximum}]")
    return value


def _replace(text, variables):
    if not isinstance(text, str):
        raise ValueError("Expected a string")
    def expand(m):
        key = m[1]
        if key not in variables:
            raise ValueError(f"Unknown variable {key}")
        return str(variables[key])
    value = VAR.sub(expand, text)
    if not value.strip() or len(value) > 4096 or "\x00" in value:
        raise ValueError("Expected nonempty text up to 4096 characters")
    return value.replace("\r\n", "\n").replace("\r", "\n")


def _color(value):
    if not isinstance(value, str) or not re.fullmatch(r"#[\da-fA-F]{6}", value):
        raise ValueError("Colors use #RRGGBB")
    return tuple(bytes.fromhex(value[1:]))


def _image(root, name, size, fit):
    if PureWindowsPath(name).anchor or ":" in name or ".." in PureWindowsPath(name).parts:
        raise ValueError("Image must be relative to the template folder")
    path = (root / name).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError(f"Missing or outside the template folder: {name}")
    with Image.open(path, formats=["PNG", "JPEG", "WEBP"]) as source:
        if source.width * source.height > 40_000_000:
            raise ValueError("Source exceeds 40 MP")
        rgba = ImageOps.exif_transpose(source).convert("RGBA")
    if fit == "cover":
        return ImageOps.fit(rgba, size, Image.Resampling.LANCZOS)
    if fit != "contain":
        raise ValueError("fit must be contain or cover")
    tile = Image.new("RGBA", size)
    item = ImageOps.contain(rgba, size, Image.Resampling.LANCZOS)
    tile.alpha_composite(item, ((size[0]-item.width)//2, (size[1]-item.height)//2))
    return tile


def _font(family, size, text, warnings):
    choices = {
        "ArialMT": "arial.ttf", "Arial-BoldMT": "arialbd.ttf", "Arial": "arial.ttf",
        "MicrosoftYaHei": "msyh.ttc", "MicrosoftYaHei-Bold": "msyhbd.ttc",
        "Georgia": "georgia.ttf", "Georgia-Bold": "georgiab.ttf",
        "TimesNewRomanPSMT": "times.ttf", "CourierNewPSMT": "cour.ttf",
        "SegoeUI": "segoeui.ttf", "SegoeUI-Bold": "segoeuib.ttf",
    }
    names = [choices.get(family)]
    if re.search(r"[\u3400-\u9fff]", text):
        names.insert(0, "msyhbd.ttc" if "bold" in family.lower() else "msyh.ttc")
    names.extend(["DejaVuSans.ttf", "arial.ttf"])
    for name in filter(None, names):
        try:
            font = ImageFont.truetype(name, size)
        except OSError:
            continue
        if name != choices.get(family):
            warnings.append(f"Approximate preview font for {family}: {name}")
        return font
    warnings.append(f"Pillow fallback for {family}. Check glyphs and spacing.")
    return ImageFont.load_default(size=size)


def _text(item, rect, variables, warnings):
    x, y, w, h = rect
    text = _replace(item.get("text"), variables)
    family = _replace(item.get("font", "ArialMT"), variables)
    if len(family) > 100 or re.search(r"[\\/:()\r\n]", family):
        raise ValueError("Use a PostScript font name")
    size = _integer(item.get("size", 48), "size", 1, 1200)
    rgb = _color(_replace(item.get("color", "#000000"), variables))
    face = _font(family, size, text, warnings)
    tile = Image.new("RGBA", (w, h))
    draw = ImageDraw.Draw(tile)
    spacing = max(1, size // 5)
    # Match the cap-height origin of Photoshop's paragraph text on reflow.
    top = max(0, min(face.getbbox("H")[1], face.getbbox(text.split("\n")[0])[1]))
    box = draw.multiline_textbbox((0, -top), text, font=face, spacing=spacing)
    if box[2] > w or box[3] > h:
        warnings.append(f"Possible text overflow: {item['name']}")
    draw.multiline_text((0, -top), text, fill=rgb, font=face, spacing=spacing)
    layer = ps.TextLayer_8bit(
        item["name"], text, font=family, font_size=float(size),
        fill_color=[1.0, *(c / 255 for c in rgb)], position_x=x, position_y=y,
        box_width=w, box_height=h)
    return layer, tile, text


def _prepare(manifest, variables):
    source = Path(manifest).resolve()
    data = _load(source)
    if not isinstance(data, dict) or not isinstance(data.get("variables", {}), dict):
        raise ValueError("Expected a JSON object with optional variables")
    values = data.get("variables", {}).copy()
    if variables is not None:
        if not isinstance(variables, dict):
            raise ValueError("variables must be an object")
        values.update(variables)
    width = _integer(data.get("width"), "width")
    height = _integer(data.get("height"), "height")
    layers = data.get("layers")
    if width * height > MAX_PIXELS or not isinstance(layers, list) or not 1 <= len(layers) <= 100:
        raise ValueError("Use a canvas up to 18 MP and 1–100 layers")
    doc = ps.LayeredFile_8bit(ps.enum.ColorMode.rgb, width, height)
    canvas = Image.new("RGBA", (width, height))
    native, text_tiles, expected, warnings = [], {}, [], []
    budget = 80_000_000
    for item in layers:
        if not isinstance(item, dict):
            raise ValueError("Each layer must be an object")
        name = item.get("name")
        if (not isinstance(name, str) or not name.strip() or len(name.encode()) > 250
                or "\0" in name or any(row["name"] == name for row in expected)):
            raise ValueError("Use a unique nonempty name for each layer (250 UTF-8 bytes max)")
        x = _integer(item.get("x", 0), "x", 0, width-1)
        y = _integer(item.get("y", 0), "y", 0, height-1)
        w = _integer(item.get("width", width-x), "layer width", 1, width-x)
        h = _integer(item.get("height", height-y), "layer height", 1, height-y)
        budget -= w*h
        if budget < 0:
            raise ValueError("Combined layer area exceeds 80 MP")
        kind, text = item.get("type"), None
        if kind == "text":
            layer, tile, text = _text(item, (x,y,w,h), values, warnings)
            text_tiles[name] = (x, y, tile)
        else:
            if kind == "image":
                tile = _image(source.parent, _replace(item.get("path"), values),
                              (w,h), item.get("fit","contain"))
            elif kind == "solid":
                rgb = _color(_replace(item.get("color"), values))
                tile = Image.new("RGBA", (w,h), rgb)
            else:
                raise ValueError(f"Unsupported layer type {kind}")
            planes = np.array(tile).transpose(2, 0, 1).copy()
            layer = ps.ImageLayer_8bit(planes, name, width=w, height=h,
                                      pos_x=x + w//2, pos_y=y + h//2)
        native.append(layer)
        canvas.alpha_composite(tile, (x, y))
        expected.append({"name":name, "kind":"type" if kind=="text" else "pixel", "text":text})
    for layer in reversed(native):
        doc.add_layer(layer)
    return doc, canvas, text_tiles, expected, warnings


def _write_cached(raw, path, canvas, tiles):
    # psd-tools initially returns opaque bytes for PhotoshopAPI's empty
    # dictionaries. Only normalize their tokens inside our staged TySh data.
    log = logging.getLogger("psd_tools.psd.tagged_blocks")
    def known_warning(record):
        return record.getMessage() != "Failed to read engine data"
    log.addFilter(known_warning)
    try:
        file = PSDImage.open(raw)
    finally:
        log.removeFilter(known_warning)
    for layer in file:
        name = layer.name.rstrip("\0")
        layer.tagged_blocks[Tag.UNICODE_LAYER_NAME].data.value = name
        # PhotoshopAPI 0.9.1 can emit iOpa=0 even when opacity is 255.
        # Omit the override so Photoshop uses the standard 100% fill.
        if Tag.BLEND_FILL_OPACITY in layer.tagged_blocks:
            del layer.tagged_blocks[Tag.BLEND_FILL_OPACITY]
        if layer.kind != "type":
            continue
        engine = layer._data.text_data[b"EngineData"]
        if isinstance(engine.value, bytes):
            engine.value = engine.value.replace(b"/Properties <<>>", b"/Properties << >>")
            engine.value = engine.value.replace(b"/Children []", b"/Children [ ]")
        # PhotoshopAPI supplies the native TySh descriptor. Add its missing
        # RGBA preview channels so non-typesetting readers can see the label.
        x, y, tile = tiles[name]
        record = layer._record
        record.left, record.top = x, y
        record.right, record.bottom = x + tile.width, y + tile.height
        for channel in [-1, 0, 1, 2]:
            payload = ChannelData(compression=Compression.RLE)
            payload.set_data(tile.getchannel("RGBA"[channel]).tobytes(), tile.width, tile.height, 8)
            layer._channels.append(payload)
            record.channel_info.append(ChannelInfo(ChannelID(channel), 2 + len(payload.data)))
    merged = Image.new("RGB", canvas.size, "white")
    merged.paste(canvas, mask=canvas.getchannel("A"))
    channels = [c.tobytes() for c in merged.split()]
    if canvas.getchannel("A").getextrema()[0] < 255:
        channels.append(canvas.getchannel("A").tobytes())
        file._record.header.channels = 4
        info = file._record.layer_and_mask_information.layer_info
        info.layer_count = -abs(info.layer_count)
    file._record.image_data.set_data(channels, file._record.header)
    file.save(path)


def inspect_psd(path):
    """Return document dimensions and a bottom-up list of top-level layers."""
    file = PSDImage.open(path)
    return {"width":file.width, "height":file.height,
            "layers":[{"name":l.name.rstrip("\0"), "kind":l.kind,
                       "text":l.text.replace("\r", "\n") if l.kind=="type" else None}
                      for l in file]}


def _targets(output):
    dst = Path(output)
    if dst.suffix.lower() != ".psd":
        raise ValueError("Output must end in .psd")
    targets = dst, dst.with_suffix(".png")
    for file in targets:
        if os.path.lexists(file):
            raise FileExistsError(f"Output exists: {file.name}")
    return targets


def build(manifest, output, variables=None):
    """Write two new files and return independently verified layer metadata."""
    psd, png = _targets(output)
    doc, canvas, tiles, expected, warnings = _prepare(manifest, variables)
    psd.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        raw, final, proof = [Path(temp)/name for name in ("raw.psd","out.psd","preview.png")]
        doc.write(raw, force_overwrite=False)
        _write_cached(raw, final, canvas, tiles)
        info = inspect_psd(final)
        if info["layers"] != expected or (info["width"], info["height"]) != canvas.size:
            raise ValueError("PSD layer read-back failed")
        canvas.save(proof)
        created = []
        try:
            for source, dest in [(final, psd), (proof, png)]:
                with source.open("rb") as src, dest.open("xb") as dst:
                    created.append(dest)
                    shutil.copyfileobj(src, dst)
        except Exception:
            for path in created:
                path.unlink(missing_ok=True)
            raise
    return {**info, "warnings":list(dict.fromkeys(warnings))}


def batch(manifest, jobs, outdir):
    """Validate output names first. Each successfully written pair is retained."""
    rows = _load(jobs)
    if not isinstance(rows, list) or not rows:
        raise ValueError("Expected a nonempty job array")
    pending, reserved = [], set()
    for job in rows:
        name = job.get("name") if isinstance(job, dict) else None
        if (not isinstance(name, str) or not re.fullmatch(r"[\w-]{1,80}", name)
                or PureWindowsPath(name).is_reserved() or name.casefold() in reserved):
            raise ValueError("Use unique names with letters, numbers, underscores or hyphens")
        reserved.add(name.casefold())
        dst, _ = _targets(Path(outdir) / (name + ".psd"))
        pending.append((dst, job.get("variables", {})))
    return {dst.stem:build(manifest, dst, values) for dst, values in pending}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    create = sub.add_parser("build")
    create.add_argument("manifest")
    create.add_argument("output")
    create.add_argument("--set", action="append", default=[], metavar="KEY=VALUE")
    sub.add_parser("inspect").add_argument("path")
    many = sub.add_parser("batch")
    for field in ("manifest", "jobs", "outdir"):
        many.add_argument(field)
    args = parser.parse_args()
    try:
        if args.command == "build":
            info = build(args.manifest, args.output, dict(v.split("=", 1) for v in args.set))
        elif args.command == "inspect":
            info = inspect_psd(args.path)
        else:
            info = batch(args.manifest, args.jobs, args.outdir)
    except (OSError, RuntimeError, ValueError) as exc:
        parser.exit(2, f"Error: {exc}\n")
    print(json.dumps(info, ensure_ascii=False, indent=2), file=_cli_output)


_cli_output = sys.stdout
if __name__ == "__main__":
    # PhotoshopAPI's native writer logs to descriptor 1. Keep the CLI's JSON
    # channel machine-readable without redirecting streams on library import.
    with os.fdopen(os.dup(1), "w", encoding="utf-8") as _cli_output:
        os.dup2(2, 1)
        main()
