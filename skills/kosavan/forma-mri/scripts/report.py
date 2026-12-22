"""Build a local, self-contained MRI booklet from the viewer's display data."""

import base64
from math import ceil, cos, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas


W, H = A4
MARGIN, WIDTH = 38, W - 76
NIGHT, INK, PAPER = "#131525", "#151930", "#FFFFFF"
MUTED, LINE, LAV = "#505976", "#DDE1EC", "#C4BBFC"
TAGS = ("#FF9179", "#FFC25A", "#5EDFFF", "#BCABF8", "#80E4BB")
FONTS = Path(__file__).resolve().parents[1] / "assets" / "fonts"
REG, MED, BOLD, TITLE, LOGO = "Onest410", "Onest550", "Onest650", "Unbounded510", "Unbounded610"


def _surface(objects):
    """Orthographic thumbnail of supplied geometry, with no WebGL dependency."""
    az, el = -0.68, 0.105
    rotation = np.array([
        [cos(az), 0, -sin(az)],
        [-sin(az) * sin(el), cos(el), -cos(az) * sin(el)],
        [sin(az) * cos(el), sin(el), cos(az) * cos(el)],
    ])
    palette = np.array([[247, 237, 222], [78, 223, 218], [174, 145, 255], [255, 166, 188]])
    faces, colors = [], []
    for rec in objects.values():
        points = np.frombuffer(base64.b64decode(rec["p"]), "<f4").reshape(-1, 3) @ rotation.T
        indices = np.frombuffer(base64.b64decode(rec["i"]), "<u2").reshape(-1, 3)
        shade = np.frombuffer(base64.b64decode(rec["a"]), "u1") / 255
        tri = points[indices]
        normal = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        # Smooth lighting at shared vertices before averaging per triangle.
        n = np.zeros_like(points)
        for column in indices.T:
            np.add.at(n, column, normal)
        n /= np.maximum(1e-8, np.linalg.norm(n, axis=1, keepdims=True))
        n[n[:, 2] < 0] *= -1
        light = (n @ [-0.5, 0.6, 0.63]).clip(0, 1)
        rim = (1 - n[:, 2]) ** 3
        rgb = palette[rec["kind"]] * (0.36 + 0.68 * light[:, None])
        rgb += rim[:, None] * [98, 116, 164] + [0, 4, 16]
        rgb *= 0.3 + 0.7 * shade[:, None]
        colors.append(rgb[indices].mean(axis=1).clip(0, 255).astype("uint8"))
        faces.append(tri)
    tri, rgb = np.concatenate(faces), np.concatenate(colors)
    xy = tri[:, :, :2]
    lo, hi = xy.min(axis=(0, 1)), xy.max(axis=(0, 1))
    scale = np.array([1, -1]) * (1810 / max(1e-8, np.max(hi - lo)))
    center = (lo + hi) / 2
    xy = (xy - center) * scale + 920
    image = Image.new("RGB", (1840, 1840), NIGHT)
    draw = ImageDraw.Draw(image)
    visible = Image.new("I", image.size)
    ids = np.repeat(np.arange(1, len(faces) + 1), [len(part) for part in faces])
    mask = ImageDraw.Draw(visible)
    for i in np.argsort(tri[:, :, 2].mean(axis=1)):
        vertices = xy[i].ravel().tolist()
        draw.polygon(vertices, tuple(rgb[i].tolist()))
        mask.polygon(vertices, int(ids[i]))
    # A pin is drawn only when the projected anchor lands on its own surface.
    pins = []
    for i, rec in enumerate(objects.values(), 1):
        if rec.get("point") is None or not rec.get("title"):
            continue
        x, y = ((np.asarray(rec["point"]) @ rotation.T)[:2] - center) * scale + 920
        if 0 <= x < 1840 and 0 <= y < 1840 and visible.getpixel((int(x), int(y))) == i:
            pins.append((x / 1840, y / 1840, rec["title"], rec["kind"]))
    return image.resize((1024, 1024), Image.Resampling.LANCZOS), pins


def _lines(value, font, size, width):
    """Break lines by measured width, splitting an overlong token only as needed."""
    def fits(s):
        return pdfmetrics.stringWidth(s, font, size) <= width

    line = ""
    for word in value.split():
        if line and not fits(line + " " + word):
            yield line
            line = ""
        if not fits(word):
            for char in word:
                if not fits(line + char):
                    yield line
                    line = ""
                line += char
        else:
            line = (line + " " + word).lstrip()
    if line:
        yield line


def write_pdf(path, data, frame):
    """Render a study. The frame callback accepts one-based series and slice IDs."""
    for font in (REG, MED, BOLD, TITLE, LOGO):
        pdfmetrics.registerFont(TTFont(font, str(FONTS / f"{font}.ttf")))
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    canvas = Canvas(str(path), pagesize=A4, pageCompression=1, invariant=1)
    canvas.setAuthor("Forma")
    canvas.setCreator("Forma")
    canvas.setTitle("Forma MRI")
    canvas.setSubject("MRI image guide")

    def tr(en, ru):
        return ru if data["lang"] == "ru" else en

    def text(x, y, value, size=10, color=INK, font=REG, align="left", width=None):
        if width:
            size *= min(1, width / max(1, pdfmetrics.stringWidth(value, font, size)))
        canvas.setFillColor(HexColor(color))
        canvas.setFont(font, size)
        method = {"left": canvas.drawString, "right": canvas.drawRightString,
                  "center": canvas.drawCentredString}[align]
        method(x, H - y, value)

    def paragraph(x, y, value, width, size, color, leading, font=REG):
        for line in _lines(value, font, size, width):
            text(x, y, line, size, color, font)
            y += leading

    def box(x, y, w, h, color, r=0):
        canvas.setFillColor(HexColor(color))
        canvas.roundRect(x, H - y - h, w, h, r, stroke=0, fill=1)

    def rule(y, color=LINE):
        canvas.setStrokeColor(HexColor(color))
        canvas.setLineWidth(0.65)
        canvas.line(MARGIN, H - y, W - MARGIN, H - y)

    series = data["series"]
    keys = sorted(series, key=int)
    notes = data.get("notes", [])
    # Keep annotations paired with their source image even for very wide text.
    rows = []
    for idx, note in enumerate(notes):
        head = list(_lines(note["title"], BOLD, 12.5, 303))
        body = list(_lines(note["text"], REG, 10.4, 303))
        height = max(204, 76 + 16 * len(head) + 14 * len(body))
        if not rows or sum(item[-1] for item in rows[-1]) + height > 630:
            rows.append([])
        rows[-1].append((idx, note, head, body, height))
    index_pages = ceil(len(keys) / 8) if not notes and len(keys) > 1 else 0
    plate_start = 2 + len(rows) + index_pages
    pages = plate_start - 1 + ceil(len(keys) / 3)
    series_label = tr("Series", "Серия")
    slice_label = tr("Slice", "Срез")
    warning = tr("Not medical advice. Accuracy is not guaranteed. Consult a radiologist.",
                 "Это не медицинская рекомендация. Точность не гарантируется. Обратитесь к рентгенологу.")

    def header(section):
        page = canvas.getPageNumber()
        cover = page == 1
        primary, secondary = (PAPER, "#BEC4DD") if cover else (INK, MUTED)
        canvas.bookmarkPage(f"p{page}")
        canvas.addOutlineEntry(section + f"  /  {page:02d}", f"p{page}")
        if cover:
            box(0, 0, W, H, NIGHT)
        canvas.saveState()
        canvas.translate(49, H - 40)
        canvas.rotate(-38)
        canvas.setLineWidth(1.6)
        canvas.setStrokeColor(HexColor(LAV if cover else "#6759C4"))
        for i in (3, 6.6, 10.2):
            canvas.ellipse(-i * 0.76, -i * 1.12, i * 0.76, i * 1.12)
        canvas.restoreState()
        text(66, 45, "Forma", 14.7, primary, LOGO)
        text(143, 44, tr("MRI    /    IMAGE GUIDE", "МРТ    /    АТЛАС СРЕЗОВ"), 8.5, secondary, MED)
        text(W - MARGIN, 44, section, 10, primary, MED, "right")
        for y in (63, 792):
            rule(y, "#383C52" if cover else LINE)
        text(38, 812, warning, 9.2, secondary, MED, width=455)
        text(W - 38, 812, f"{page:02d}   /   {pages:02d}", 9, secondary, MED, "right", 56)

    def scan(k, number, x, y, width, height, note=None, color=LAV):
        image = frame(int(k), number)
        dx, dy = 1, 1
        spacing = series[str(k)].get("spacing")
        if spacing and all(spacing):
            dy, dx = spacing
        scale = min((width - 6) / (image.width * dx), (height - 6) / (image.height * dy))
        w, h = image.width * dx * scale, image.height * dy * scale
        left, top = x + (width - w) / 2, y + (height - h) / 2
        box(x, y, width, height, "#000000", 8)
        # Bound embedded image size without altering the source or marker coordinates.
        preview = image.copy()
        preview.thumbnail((ceil(3 * w), ceil(3 * h)), Image.Resampling.LANCZOS)
        canvas.drawImage(ImageReader(preview), left, H - top - h, w, h)
        if note and note.get("x") is not None and note.get("y") is not None:
            cx, cy = left + note["x"] * dx * scale, top + note["y"] * dy * scale
            r = note.get("r") or image.width * 0.04
            canvas.saveState()
            clip = canvas.beginPath()
            clip.rect(left, H - top - h, w, h)
            canvas.clipPath(clip, stroke=0)
            for stroke, line in ((NIGHT, 2.3), (color, 1.45)):
                canvas.setStrokeColor(HexColor(stroke))
                canvas.setLineWidth(line)
                canvas.ellipse(cx - r * dx * scale, H - cy - r * dy * scale,
                               cx + r * dx * scale, H - cy + r * dy * scale)
            canvas.restoreState()

    def plate_link(k, x, y):
        target = plate_start + keys.index(k) // 3
        text(x, y, f"{target:02d}  →", 10, "#5847AB", BOLD, "right")
        canvas.linkRect("", f"p{target}", (x - 40, H - y - 5, x, H - y + 12), thickness=0)

    header(tr("Overview", "Обзор"))
    title_size = 30
    while title_size >= 8:
        title_lines = list(_lines(data["title"], TITLE, title_size, WIDTH))
        if len(title_lines) < 2 or (len(title_lines) == 2 and title_size <= 22):
            break
        title_size -= 1
    for i, line in enumerate(title_lines):
        text(38, 104 + i * 26, line, title_size, PAPER, TITLE, width=WIDTH)
    summary = tr("Series", "Серий") + f"   {len(keys)}      /      " + tr("Slices", "Срезов")
    summary += f"   {sum(item['count'] for item in series.values())}"
    if notes:
        summary += "      /      " + tr("Notes", "Заметок") + f"   {len(notes)}"
    text(39, 153 if len(title_lines) > 1 else 132, summary, 11, "#C0C4DA", MED)
    canvas.setStrokeColor(HexColor("#2D304D"))
    canvas.setLineWidth(0.7)
    for radius in (118, 157, 188):
        canvas.circle(W / 2, H - 358, radius)
    if data.get("objects"):
        image, pins = _surface(data["objects"])
        canvas.drawImage(ImageReader(image), W / 2 - 189, H - 547, 378, 378, mask=[19, 19, 21, 21, 37, 37])
        placed = [[], []]
        for u, v, label, kind in pins:
            x, y = W / 2 - 189 + 378 * u, 169 + 378 * v
            side = int(u > 0.5)
            lines = list(_lines(label, BOLD, 9.5, 104))
            if (not 172 < x < W - 172 or len(lines) > 2 or len(placed[side]) >= 3
                    or any(abs(y - previous) < 52 for previous in placed[side])):
                continue
            placed[side].append(y)
            color = ("#EFE6DD", "#5ADAD4", LAV, "#FFAFBB")[kind]
            canvas.setStrokeColor(HexColor(color))
            canvas.setLineWidth(1.05)
            canvas.line(x, H - y, W - 151 if side else 151, H - y)
            canvas.setFillColor(HexColor(color))
            canvas.setStrokeColor(HexColor(NIGHT))
            canvas.circle(x, H - y, 4.5, fill=1)
            left = W - 159 if side else 38
            box(left, y - 10 - 6 * len(lines), 121, 20 + 12 * len(lines), "#272B42", 8)
            for j, line in enumerate(lines):
                text(left + 8, y + 9 - 6 * len(lines) + 12 * j, line, 9.5, color, BOLD)
        caption = tr("3D illustration from supplied surfaces. Shapes and colors are approximate.",
                     "3D-иллюстрация по заданным поверхностям. Форма и цвет условны.")
    else:
        k = max(keys, key=lambda key: series[key]["count"])
        count = series[k]["count"]
        selected = sorted({1 + round((count - 1) * f) for f in (0.35, 0.42, 0.5, 0.58, 0.65)})
        for i, number in enumerate(selected):
            offset = i - (len(selected) - 1) / 2
            canvas.saveState()
            canvas.translate(W / 2 + 56 * offset, H - 358 + 14 * offset)
            canvas.transform(0.86, -0.34, 0, 1, 0, 0)
            box(-130, H - 130, 260, 260, "#8573C6" if i < len(selected) - 1 else LAV, 9)
            scan(k, number, -128, H - 128, 256, 256)
            canvas.restoreState()
        caption = f"{series_label} {k}    /    " + tr("Slice order", "Порядок срезов")
        caption += "   " + "   ·   ".join(map(str, selected))
    text(W / 2, 572, caption, 10, "#C0C4DA", MED, "center", WIDTH)
    rule(594, "#383C52")
    text(38, 627, tr("How to find a slice", "Как найти срез"), 16.5, PAPER, TITLE)
    paragraph(38, 652, tr(
        "Open the companion HTML file, choose MRI slices and select a series. Move the slider to the number below the image. Numbers follow the viewer and may differ from those on the scanner.",
        "Откройте HTML-файл, перейдите в «Срезы МРТ» и выберите серию. Установите ползунок на число под снимком. Номера совпадают с просмотрщиком и могут отличаться от нумерации томографа."
    ), 515, 11.6, "#DEE1F2", 16.5)
    box(38, 711, WIDTH, 64, "#23263D", 10)
    text(51, 732, tr("For discussion with a radiologist", "Для обсуждения с рентгенологом"), 11, LAV, BOLD)
    paragraph(51, 750, tr(
        "Only selected images are shown. Bring the original DICOM study to your appointment. The illustrations and notes may contain errors and cannot establish a diagnosis.",
        "Здесь показана только часть снимков. Возьмите на приём исходное исследование DICOM. Иллюстрации и заметки могут содержать ошибки. По ним нельзя ставить диагноз."
    ), WIDTH - 26, 10, "#D6DAEC", 13)
    canvas.showPage()

    for block in rows:
        header(tr("Notes", "Заметки"))
        text(38, 107, tr("Notes on selected slices", "Заметки к срезам"), 23, INK, TITLE)
        caption = tr("Supplied notes linked to the indicated slices.",
                     "Заметки из входного файла привязаны к указанным срезам.")
        if any("x" in item[1] for item in block):
            caption = tr("Supplied notes. Any circles are approximate visual guides.",
                         "Заметки из входного файла. Круги показывают примерное положение меток.")
        text(38, 130, caption, 10.4, MUTED)
        y = 150
        for idx, note, head, body, height in block:
            k, number = str(note["series"]), note["frame"]
            color = TAGS[idx % len(TAGS)]
            rule(y)
            scan(k, number, 38, y + 14, 192, height - 46, note, color)
            text(38, y + height - 16, f"{series_label} {k}   /   {slice_label} {number}", 9.6, INK, MED)
            box(251, y + 15, 28, 21, color, 6)
            text(265, y + 29, f"{idx + 1:02d}", 10, INK, BOLD, "center", 24)
            text(289, y + 29, series[k]["name"], 10, MUTED, MED, width=215)
            plate_link(k, W - 38, y + 29)
            ty = y + 59
            for line in head:
                text(251, ty, line, 12.5, INK, BOLD)
                ty += 16
            for line in body:
                text(251, ty + 6, line, 10.4, MUTED)
                ty += 14
            y += height
        canvas.showPage()

    for idx in range(index_pages):
        header(tr("Index", "Указатель"))
        text(38, 107, tr("Series index", "Указатель серий"), 23, INK, TITLE)
        text(38, 130, tr("Select a page number to open the corresponding images.",
                         "Нажмите на номер страницы, чтобы перейти к снимкам."), 10.4, MUTED)
        box(38, 149, WIDTH, 30, "#F1F0FC", 6)
        for x, label in ((48, series_label), (237, tr("Plane", "Плоскость")),
                         (364, tr("Pixels", "Пиксели")), (449, tr("Slices", "Срезов")),
                         (509, tr("Page", "Стр."))):
            text(x, 168, label, 9, "#514791", BOLD)
        chunk = keys[idx * len(keys) // index_pages : (idx + 1) * len(keys) // index_pages]
        height = 450 / len(chunk)
        thumb = min(117, height - 14)
        for j, k in enumerate(chunk):
            rec, y = series[k], 183 + (j + 0.5) * height
            n = (rec["count"] + 1) // 2
            scan(k, n, 45, y - thumb / 2 - 3, thumb, thumb)
            text(56 + thumb, y - 6, f"{k.zfill(2)}   {rec['name']}", 10, INK, BOLD, width=170 - thumb)
            text(56 + thumb, y + 10, f"{slice_label} {n}", 9, MUTED, MED, width=170 - thumb)
            text(237, y, rec["plane"], 10, MUTED, width=114)
            text(364, y, f"{rec['cols']} × {rec['rows']}", 10, INK, width=76)
            text(449, y, str(rec["count"]), 10, INK)
            plate_link(k, 545, y)
            rule(y - 3 + height / 2)
        box(38, 648, WIDTH, 125, NIGHT, 10)
        k = chunk[0]
        n = (series[k]["count"] + 1) // 2
        scan(k, n, 48, 658, 111, 105)
        text(177, 677, f"{series_label} {k}   /   {slice_label} {n}", 11, LAV, BOLD)
        paragraph(177, 699, tr(
            "Each row groups images from one series. The number of pixels gives the width and height of a frame. A series may show a different plane or cover a different area, so the same slice number can show a different location.",
            "В каждой строке собраны снимки одной серии. Размер в пикселях указывает ширину и высоту кадра. Плоскость и область съёмки могут меняться, поэтому срезы с одинаковыми номерами в разных сериях могут показывать разные участки."
        ), 358, 10.4, "#DEE1F2", 14)
        canvas.showPage()

    for start in range(0, len(keys), 3):
        header(tr("Images", "Снимки"))
        text(38, 107, tr("Selected MRI slices", "Избранные срезы МРТ"), 23, INK, TITLE)
        text(38, 130, tr("Sampled from each series. Images are resized to fit and do not share a scale.",
                         "Выборка из каждой серии. Снимки подогнаны под размер страницы. Масштаб различается."),
             10.3, MUTED, width=WIDTH)
        group = keys[start:start + 3]
        for j, k in enumerate(group):
            rec = series[k]
            count = rec["count"]
            y = 150 + j * 630 / len(group)
            rule(y)
            box(38, y + 10, 28, 21, TAGS[(start + j) % len(TAGS)], 6)
            text(52, y + 24, k.zfill(2), 10, INK, BOLD, "center", 24)
            text(76, y + 24, rec["name"], 11.4, INK, BOLD, width=248)
            text(W - 38, y + 24, f"{rec['plane']}    /    {tr('Slices', 'Срезов')}   {count}",
                 10, MUTED, MED, "right", 220)
            single = len(group) == 1
            n = min(count, 4 if single else 3)
            cols = 2 if single and n > 1 else n
            w = (WIDTH - 9 * (cols - 1)) / cols
            h = (630 / len(group) - 40) / ceil(n / cols) - 30
            for m in range(n):
                number = 1 + round((count - 1) * ((m + 0.5) / n))
                x, top = 38 + (m % cols) * (w + 9), y + 40 + (m // cols) * (h + 30)
                scan(k, number, x, top, w, h)
                text(x, top + h + 15, f"{slice_label} {number}", 9.6, INK, MED)
        canvas.showPage()
    canvas.save()
