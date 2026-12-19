"""Offline sketchbook examples and private App template drafts. No network or account state."""

import json
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit
from zipfile import ZipFile

from card_studio import ROOT, read_json, write_json
from print_cards import CATALOG, color
from print_cards import run_command as compose

EXAMPLES = ROOT / "assets/examples/sketchbook"
LABELS = {
    "name": "昵称",
    "title": "身份",
    "description": "简介",
    "email": "邮箱",
    "website": "网站",
    "phone": "电话",
    "socialLinks[0].identifier": "首个社交账号",
    "frontImageUrl": "双面人物图",
}
PREVIEWS = ("frontPreview", "backPreview", "thumbnail")


def example(style, out):
    preset = read_json(EXAMPLES / "catalog.json")[style]
    return compose(
        SimpleNamespace(
            style=style,
            out=out,
            profile=EXAMPLES / f"{style}.json",
            wordmark=preset["wordmark"],
            character_name=preset["character"],
            credit=preset["credit"],
            portrait_box=preset["portraitBox"],
            detail_box=preset["detailBox"],
        )
    )


def https_asset(value):
    url = urlsplit(value if isinstance(value, str) else "")
    if (
        url.scheme != "https"
        or not url.hostname
        or url.username is not None
        or url.password is not None
        or not Path(url.path).name
        or url.path.endswith("/")
    ):
        raise ValueError("Use a public HTTPS file URL for each asset")
    return value


def draft(folder, urls=None):
    """Keep a single live hero in the base, moving only the separate foreground."""
    folder = Path(folder).resolve()
    design = read_json(folder / "app-design.json")
    key = design["templateId"]
    spec = read_json(CATALOG)[key]
    preset = read_json(EXAMPLES / "catalog.json")[key]
    design["variables"] = {"showQr": False, "showSocial": True}
    motion = {"schema": "card_document_v2", "faces": []}
    files = {}
    schema = []

    def asset(path):
        local = (folder / path).resolve()
        if not local.is_relative_to(folder) or not local.is_file():
            raise ValueError(f"Missing or external template asset: {path}")
        files[path] = "asset"
        return path if urls is None else https_asset(urls.get(path))

    with ZipFile(folder / "v2/card.kiraify") as archive:
        faces = json.loads(archive.read("card.json"))["faces"]
    report = read_json(folder / "v2/layer-report.json")
    for side in ("front", "back"):
        if not report["ok"] or not report["faces"][side]["zeroTiltPixelMatch"]:
            raise ValueError(f"Rebuild V2 and check {side} before export")
        (face,) = [f for f in faces if f["side"] == side]
        layers = face["motion"]["parallaxLayers"]
        elements = design[side]["elements"]
        base = layers[0]
        if base.get("source") != "card" or sum(layer["id"] == "hero" for layer in layers) != 1:
            raise ValueError(f"Expected a card base and one hero on {side}")
        moving = [base]
        for n, layer in enumerate(layers[1:], 1):
            if layer["id"] == "hero":
                continue
            (foreground,) = [e for e in elements if e["id"] == layer["id"]]
            if foreground["type"] != "image" or foreground.get("binding"):
                raise ValueError("Only static foreground art may be baked into motion")
            elements.remove(foreground)
            layer["imageUrl"] = asset(f"v2/{side}-layer-{n}.png")
            moving.append(layer)
        face["motion"]["parallaxLayers"] = moving
        motion["faces"].append({"side": side, "motion": face["motion"]})
        (hero,) = [e for e in elements if e.get("binding") == "frontImageUrl"]
        if hero["id"] != "hero" or hero["type"] != "image":
            raise ValueError(f"Invalid replaceable artwork on {side}")
        for e in elements:
            if e["type"] == "image":
                e["fallback"] = asset(e["fallback"])
            if e is hero:
                # The App skips treatment of the baked sample by the final filename.
                e["style"]["printEffect"]["sampleFile"] = Path(urlsplit(e["fallback"]).path).name
            if e["type"] == "shape":
                e["style"].setdefault("radius", 0)
            binding = e.get("binding")
            if not binding:
                continue
            if e["type"] == "text":
                e.pop("fallback", None)
                e["hideWhenEmpty"] = True
            schema.append(
                {
                    "id": f"{side}-{e['id']}",
                    "type": e["type"],
                    "binding": binding,
                    "side": side,
                    "label": LABELS[binding],
                    "editable": True,
                    "style": deepcopy(e["style"]),
                    "frame": {"x": e["x"], "y": e["y"], "width": e["w"], "height": e["h"]},
                }
            )
    vertical = spec["orientation"] == "portrait"
    width, height = design["front"]["canvasWidth"], design["front"]["canvasHeight"]
    colors = [color(spec[k]) for k in ("ink", "accent", "paper")]
    theme = {
        "templateId": key,
        "templateName": spec["name"],
        "backgroundStyle": "json_card",
        "cardDesign": json.dumps(design, ensure_ascii=False, separators=(",", ":")),
        "cardDocument": motion,
    }
    body = {
        "name": spec["name"],
        "subtitle": spec["framing"],
        "category": preset["category"],
        "tags": preset["tags"],
        "tag": spec["name"],
        "template_type": "business_card",
        "template_side": "both",
        "access_level": "free",
        "is_public": False,
        "include_background_images": True,
        "colors": colors,
        "gradient_colors": [],
        "default_values": {},
        "style_config": {},
        "color_variables": dict(zip(("primary", "accent", "paper"), colors)),
        "canvas_config": {
            "width": width,
            "height": height,
            "unit": "logical",
            "aspectRatio": width / height,
            "orientation": "vertical" if vertical else "landscape",
        },
        "layout_config": {"isVertical": vertical},
        "element_schema": schema,
        "theme_config": theme,
        "editable_schema": {s["binding"]: {"editable": True, "label": s["label"]} for s in schema},
    }
    files.update(frontPreview="preview", backPreview="preview", thumbnail="thumbnail")
    if urls is None:
        return {"mode": "local", "assets": files, "uploadPayload": body}
    if set(urls) != set(files):
        raise ValueError("Asset map must match the draft, including all three previews")
    front, back, thumbnail = [https_asset(urls[k]) for k in PREVIEWS]
    if len({front, back, thumbnail}) != 3:
        raise ValueError("Use separate front, back and thumbnail files")
    theme["previewAssets"] = {"bakedCraft": True, "backPreviewUrl": back}
    body.update(preview_url=front, thumbnail_url=thumbnail)
    return body


def run_command(args):
    if args.command == "print-example":
        return example(args.style, args.out)
    target = Path(args.out)
    if target.exists():
        raise ValueError("Choose a new output file")
    mapping = read_json(args.urls) if args.urls else None
    if args.urls and not isinstance(mapping, dict):
        raise ValueError("Expected an object mapping asset names to URLs")
    write_json(target, draft(args.folder, mapping))
    return {
        "ok": True,
        "output": str(target),
        "mode": "private_payload" if mapping is not None else "local",
        "uploaded": False,
    }
