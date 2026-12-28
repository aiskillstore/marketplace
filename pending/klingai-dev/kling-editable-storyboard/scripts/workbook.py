"""Round-trip the director's editable sheet and embed the current reviewed frames."""
import copy
import hashlib
import io
import os
import tempfile
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen

import project
import sequence
from mediaio import https_url, write_json

try:
    from openpyxl import Workbook, load_workbook
    from openpyxl.drawing.image import Image as SheetImage
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    from PIL import Image, ImageOps
except ImportError as exc:
    raise ValueError("Excel 交付需要 openpyxl 和 Pillow。请在当前 Python 环境安装 scripts/requirements.txt。") from exc

COLUMNS = [
    ("id", "镜号", 12), ("preview", "分镜图", 28), ("source", "剧本原句", 32),
    ("purpose", "叙事目的", 26), ("description", "画面与表演", 42), ("scene", "场景与站位", 25),
    ("camera", "景别与机位", 26), ("movement", "运镜", 17), ("dialogue", "台词与说话人", 30),
    ("sound", "声音", 24), ("seconds", "预计时长（秒）", 16), ("opening", "首帧构图", 32),
    ("keyframe_reason", "关键帧选择理由", 24), ("refs", "素材名（每行一个）", 21),
    ("clip_id", "所属片段", 14), ("continuity_note", "衔接复核", 26),
]
VISUAL = ("description", "scene", "camera", "movement", "opening", "refs")
MOTION = ("seconds", "dialogue", "sound")


def write_cell(ws, row, col, value):
    cell = ws.cell(row, col, value)
    if isinstance(value, str):
        cell.data_type = "s"  # Dialogue and prompts may legitimately start with '='.
    cell.font = Font(name="Calibri", size=11, color="245645")
    cell.alignment = Alignment(vertical="center", wrap_text=True)
    return cell


def headers(ws, columns):
    for col, (_, name, width) in enumerate(columns, 1):
        cell = write_cell(ws, 1, col, name)
        cell.font = Font(name="Calibri", bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="24483E")
        ws.column_dimensions[get_column_letter(col)].width = width
    ws.row_dimensions[1].height = 30
    ws.freeze_panes = "C2"
    ws.sheet_view.showGridLines = False


def frame_png(root, item, artifact, fetch):
    if urlsplit(artifact).scheme:
        if not fetch:
            return None
        with urlopen(https_url(artifact), timeout=30) as response:
            raw = response.read(30 * 1024**2 + 1)
        if len(raw) > 30 * 1024**2:
            raise ValueError(item + " 远程参考图超过 30 MB")
    else:
        raw = (root / artifact).read_bytes()
    with Image.open(io.BytesIO(raw)) as original:
        im = ImageOps.exif_transpose(original)
        data = io.BytesIO()
        im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB").save(data, format="PNG")
    content = data.getvalue()
    directory = root / "keyframes"
    directory.mkdir(exist_ok=True)
    path = directory / (item + "-" + hashlib.sha256(content).hexdigest()[:12] + ".png")
    if not path.exists():
        with tempfile.NamedTemporaryFile(dir=directory, delete=False) as tmp:
            tmp.write(content)
        os.replace(tmp.name, path)
    return path


def export(path, doc, fetch=False):
    wb = Workbook()
    wb.properties.identifier = sequence.digest(doc)
    wb.properties.title = doc["title"]
    sheet = wb.active
    sheet.title = "故事板"
    headers(sheet, COLUMNS)
    frames = {}
    states = {}
    for row, shot in enumerate(doc["shots"], 2):
        state = project.frame_state(path.parent, doc, shot)
        art = state.get("artifact")
        png = frame_png(path.parent, shot["id"], art, fetch) if art else None
        states[shot["id"]] = art or ""
        preview = "待出图" if shot.get("keyframe_reason") else "按需补图"
        if art and not png:
            preview = "外部首帧，待嵌入"
        if state["status"] in ("stale", "source_missing", "failed", "download_needed"):
            preview = "待更新关键帧"
        height = 76
        for col, (key, _, _) in enumerate(COLUMNS, 1):
            value = shot.get(key, "")
            if key == "preview":
                value = "" if png else preview
            if key == "refs":
                value = "\n".join(value)
            write_cell(sheet, row, col, value)
        if png:
            frames[shot["id"]] = str(png.relative_to(path.parent))
            picture = SheetImage(str(png))
            scale = min(184 / picture.width, 104 / picture.height, 1)
            picture.width *= scale
            picture.height *= scale
            sheet.add_image(picture, f"B{row}")
            height = max(height, picture.height * .75 + 4)
        sheet.row_dimensions[row].height = height
    sheet.auto_filter.ref = sheet.dimensions
    if sequence.approved(doc):
        clips = wb.create_sheet("视频生成清单")
        headers(clips, [(None, label, width) for label, width in (
            ("片段", 14), ("镜号与片内时间", 27), ("时长（秒）", 14), ("引用素材", 40),
            ("视频提示词", 80), ("生成首帧", 36))])
        for row, (key, group) in enumerate(sequence.groups(doc).items(), 2):
            beats, refs, prompt = sequence.detail(doc, group)
            start = group["members"][0]["id"]
            for col, value in enumerate((key, beats, group["seconds"], refs, prompt,
                                         frames.get(start) or states[start] or (start + " 待准备首帧")), 1):
                write_cell(clips, row, col, value)
            clips.row_dimensions[row].height = min(400, 50 + 23 * len(group["members"]))
    out = path.parent / "storyboard.xlsx"
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix=".xlsx", delete=False) as file:
        tmp = Path(file.name)
    try:
        wb.save(tmp)
        os.replace(tmp, out)
    finally:
        wb.close()
        tmp.unlink(missing_ok=True)
    return {"file": str(out), "sheets": wb.sheetnames, "keyframes": frames}


def apply(path, doc, edited):
    wb = load_workbook(edited, read_only=True)
    try:
        if wb.properties.identifier != sequence.digest(doc):
            raise ValueError("项目与工作簿的导出版本不同。请从当前项目重新导出，再合并修改。")
        rows = iter(wb["故事板"].values)
        labels = next(rows)
        expected = [name for _, name, _ in COLUMNS]
        if list(labels[:len(expected)]) != expected:
            raise ValueError("镜头表列名或顺序有变化，请保留导出表头。")
        values = [r for r in rows if any(v is not None and v != "" for v in r)]
    finally:
        wb.close()
    original = {s["id"]: s for s in doc["shots"]}
    result = copy.deepcopy(doc)
    result["shots"] = []
    retired = set(doc.get("retired_ids", []))
    original_names = {key.casefold(): key for key in original}
    changed, needs_frame = [], []
    for row in values:
        name = str(row[0] or "").strip()
        if not name:
            raise ValueError("新增镜头请填写唯一镜号，再导入。")
        if name.casefold() in original_names and original_names[name.casefold()] != name:
            raise ValueError(name + " 与已有镜号仅大小写不同，请保留原镜号。")
        if name.casefold() in {r.casefold() for r in retired}:
            raise ValueError(name + " 是已移除的镜号，请使用新编号。")
        old = original.get(name, {})
        shot = copy.deepcopy(old)
        for (key, _, _), raw in zip(COLUMNS, row):
            if key == "preview":
                continue
            value = "" if raw is None else str(raw)
            if key == "refs":
                value = [s.strip() for s in value.splitlines() if s.strip()]
            elif key == "seconds":
                value = float(value)
            elif key == "id":
                value = name
            if value != old.get(key, [] if key == "refs" else ""):
                shot[key] = value
        visual = bool(old and any(old.get(k) != shot.get(k) for k in VISUAL))
        motion = visual or any(old.get(k) != shot.get(k) for k in MOTION)
        if visual and shot.pop("first_frame", None):
            needs_frame.append(name)
        for kind, stale in (("image", visual), ("video", motion)):
            take = shot.get(kind + "_take", 1)
            if old and stale and (path.parent / "jobs" / name / f"{kind}-v{take}.json").exists():
                shot[kind + "_take"] = take + 1
        if shot != old:
            changed.append(name)
        result["shots"].append(shot)
    project.validate(result)
    removed = sorted(set(original) - {s["id"] for s in result["shots"]})
    if removed:
        result["retired_ids"] = sorted(retired.union(removed))
    if result != doc:
        if not sequence.approved(result):
            result.pop("approval", None)
        write_json(path, result)
    # Compare by stable ID, not Excel row position. Only propose previews.
    candidates = []
    for shot in result["shots"]:
        name = shot["id"]
        old = original.get(name)
        if not old or any(shot.get(k) != old.get(k) for k in VISUAL):
            kinds = ["image", "video"]
        elif any(shot.get(k) != old.get(k) for k in MOTION):
            kinds = ["video"]
        else:
            continue
        candidates.append({"shot": name, "clip": shot.get("clip_id"), "review": kinds,
                           "preview_args": [[kind,"--project",str(path),"--item",name,"--dry-run"] for kind in kinds]})
    return {"changed": changed, "removed": removed, "reordered": [s["id"] for s in result["shots"]] != list(original),
            "reused_frames_to_replace": needs_frame, "approved": sequence.approved(result),
            "regeneration_candidates": candidates, "generation_tasks": 0}
