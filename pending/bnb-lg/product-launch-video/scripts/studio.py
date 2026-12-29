"""Frame-accurate shot design. Authoring canvas: 1920 x 1080, 30 frames/s."""

from pathlib import Path
import math, functools
from math import sin, cos, pi
import skia as s
import numpy as np


ROOT = Path(__file__).resolve().parent.parent
A = ROOT / "assets"
W, H = 1920, 1080
WHITE = "FFFFFF"
LIGHT = "FAF9F9"
SOFT = "B6B4BC"
GREY = "77757F"
BLACK = "100F12"
INK = "17161A"
RED = "D51435"
HOT = "FF3E54"
FULL = s.Rect.MakeWH(W, H)
R = s.Rect.MakeXYWH
AA = s.SamplingOptions(s.FilterMode.kLinear, s.MipmapMode.kLinear)
FONT = s.Typeface.MakeFromFile(str(A / "manrope.ttf"))
MONO = s.Typeface.MakeFromFile(str(A / "mono.ttf"))


def sat(v):
    return min(1, max(0, v))


def lin(f, a, b):
    return sat((f - a) / (b - a))


def sm(f, a, b):
    t = lin(f, a, b)
    return t * t * (3 - 2 * t)


def e(f, a, b):
    return 1 - (1 - lin(f, a, b)) ** 4


def snap(f, a, b):
    t = lin(f, a, b)
    return t**3 / (t**3 + (1 - t) ** 3)


def mix(a, b, t):
    return a + (b - a) * t


def money(n):
    return "$0.%02d" % n


def blend(a, b, m):
    return "".join(
        "%02X" % round(mix(int(a[i : i + 2], 16), int(b[i : i + 2], 16), m)) for i in (0, 2, 4)
    )


def c(v, a=1):
    return int(v, 16) + (round(255 * sat(a)) << 24)


def p(col, alpha=1, stroke=0, blur=0):
    q = s.Paint(AntiAlias=True, Color=c(col, alpha))
    if stroke:
        q.setStyle(s.Paint.kStroke_Style)
        q.setStrokeWidth(stroke)
        q.setStrokeCap(s.Paint.kRound_Cap)
    if blur:
        q.setMaskFilter(s.MaskFilter.MakeBlur(s.BlurStyle.kNormal_BlurStyle, blur))
    return q


def rect(x, y, w, h, r, col, al=1, stroke=0, blur=0):
    if al > 0 and w > 0 and h > 0:
        C.drawRoundRect(R(x, y, w, h), r, r, p(col, al, stroke, blur))


def ell(x, y, r, col, al=1, stroke=0):
    if al > 0 and r > 0:
        C.drawCircle(x, y, r, p(col, al, stroke))


def line(x, y, X, Y, col, al=1, w=2):
    if al > 0:
        C.drawLine(x, y, X, Y, p(col, al, w))


def grad(x, y, w, h, r, cols, vertical=True):
    q = s.Paint(AntiAlias=True)
    q.setShader(
        s.GradientShader.MakeLinear([(x, y), (x if vertical else x + w, y + h)], [c(k) for k in cols])
    )
    C.drawRoundRect(R(x, y, w, h), r, r, q)


def glow(x, y, r, col, al, ratio=1):
    if al <= 0:
        return
    C.save()
    C.translate(x, y)
    C.scale(1, ratio)
    a = s.GradientShader.MakeRadial((0, 0), r, [c(col, al), c(col, al * 0.43), c(col, 0)], [0, 0.5, 1])
    C.drawRect(R(-r, -r, r * 2, r * 2), s.Paint(Shader=a))
    C.restore()


def zoom(x, y, scale, deg=0):
    C.translate(x, y)
    C.rotate(deg)
    C.scale(scale, scale)
    C.translate(-x, -y)


def clip(x, y, w, h, r):
    C.clipRRect(s.RRect.MakeRectXY(R(x, y, w, h), r, r), True)


def layer(al):
    if al >= 0.999:
        C.save()
    else:
        C.saveLayerAlpha(None, int(sat(al) * 255))


def perspective(k):
    xy = [(0, 0), (1920, 0), (1920, 1080), (0, 1080)]
    off = [(27, 80), (-17, -35), (45, 5), (-12, -48)]
    mat = s.Matrix()
    mat.setPolyToPoly(
        [s.Point(*pt) for pt in xy],
        [s.Point(x + k * dx, y + k * dy) for (x, y), (dx, dy) in zip(xy, off)],
    )
    C.concat(mat)


@functools.lru_cache(32)
def face(weight, non_latin=False):
    if not weight and not non_latin:
        return MONO
    if not weight:
        weight = 500
    v = s.FontArguments.VariationPosition
    coords = v.Coordinates([v.Coordinate(0x77676874, float(weight))])
    return (CJK if non_latin else FONT).makeClone(
        s.FontArguments().setVariationDesignPosition(v(coords))
    )


@functools.lru_cache(2048)
def layout(txt, size, weight, track):
    font = s.Font(face(weight, any(ord(ch) > 255 for ch in txt)), size)
    font.setSubpixel(True)
    font.setLinearMetrics(True)
    font.setEdging(s.Font.Edging.kAntiAlias)
    font.setHinting(s.FontHinting.kNone)
    glyph = font.textToGlyphs(txt)
    if 0 in glyph:
        raise ValueError("Unsupported glyph in " + txt)
    widths = font.getWidths(glyph)
    pos = []
    w = 0
    kerning = (0 if weight == 0 else (-0.047 if size >= 90 else -0.026)) if track is None else track
    for ww in widths:
        pos.append(w)
        w += ww + kerning * size
    b = s.TextBlobBuilder()
    b.allocRunPosH(font, glyph, pos, 0)
    return b.make(), w - kerning * size


def length(txt, size, weight=600, track=None):
    return layout(txt, size, weight, track)[1] if txt else 0


def tx(txt, x, y, size, col=WHITE, weight=600, al=1, align="l", track=None):
    if not txt or al <= 0:
        return 0
    blob, w = layout(txt, size, weight, track)
    C.drawTextBlob(blob, x - ({"c": 0.5, "r": 1, "l": 0}[align]) * w, y, p(col, al))
    return w


def mono(txt, x, y, size=23, col=SOFT, al=1, align="l", track=0.03):
    return tx(txt, x, y, size, col, 0, al, align, track)


def plus(x, y, al=1, col=WHITE, l=10):
    line(x - l, y, x + l, y, col, al, 1.7)
    line(x, y - l, x, y + l, col, al, 1.7)


def tick(x, y, size, col=WHITE, al=1):
    line(x - size * 0.49, y, x - size * 0.145, y + size * 0.33, col, al, size * 0.13)
    line(x - size * 0.145, y + size * 0.33, x + size * 0.51, y - size * 0.38, col, al, size * 0.13)


def pointer(x, y, scale=1):
    C.save()
    C.translate(x, y)
    C.scale(scale, scale)
    C.rotate(-11)
    a = s.Path()
    a.moveTo(0, 0)
    a.lineTo(2, 69)
    a.lineTo(19, 52)
    a.lineTo(31, 79)
    a.lineTo(44, 72)
    a.lineTo(31, 46)
    a.lineTo(56, 46)
    a.close()
    C.save()
    C.translate(0, 5)
    C.drawPath(a, p("000000", 0.43, 7, 6))
    C.restore()
    q = p(WHITE, 1, 8)
    q.setStrokeJoin(s.Paint.kRound_Join)
    C.drawPath(a, q)
    C.drawPath(a, p("141318"))
    C.restore()


CJK = s.Typeface.MakeFromFile(str(A / "NotoSansSC.ttf"))


def init(plan, media, allow_native_glass=False):
    global NATIVE_GLASS
    NATIVE_GLASS = allow_native_glass is True
    global B, SCENES, ACC, INK, PAPER, TEXT, BASE, MUTE, SWATCH, DARK, ZH, MEDIA, ON_ACC
    B = plan["brand"]
    SCENES = plan["shots"]
    MEDIA = media
    ACC, INK, PAPER = B["accent"], B["ink"], B["paper"]
    DARK = B.get("theme", "dark") == "dark"
    ZH = B.get("locale", "en") == "zh"
    TEXT, BASE = (PAPER, INK) if DARK else (INK, PAPER)
    MUTE = blend(TEXT, BASE, 0.35)
    SWATCH = blend(BASE, WHITE, 0.065) if DARK else WHITE
    ON_ACC = WHITE if bright(ACC) < 0.175 else "101114"
    if contrast(TEXT, BASE) < 5.5 or contrast(TEXT, SWATCH) < 4.5:
        raise ValueError("Choose a more contrasting ink and paper")
    if contrast(ACC, BASE) < 2.3:
        raise ValueError("Choose a higher contrast accent")
    if contrast(ON_ACC, ACC) < 4.5:
        raise ValueError("Choose a more readable accent")
    sunset.cache_clear()
    still.cache_clear()


def bright(h):
    a = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return sum(
        k * ((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
        for k, v in zip([0.2126, 0.7152, 0.0722], a)
    )


def contrast(a, b):
    x, y = sorted([bright(a), bright(b)])
    return (y + 0.05) / (x + 0.05)


def label(txt, x, y, size, maxw, col=None, weight=620, a=1, align="l", floor=26, track=None):
    if not txt or a <= 0:
        return
    ratio = min(1, maxw / length(txt, size, weight, track))
    z = round(size * ratio, 2)
    if z < floor:
        raise ValueError("Text below readability threshold at " + str(z) + " px. Shorten " + txt)
    tx(txt, x, y, z, col or TEXT, weight, a, align, track)


def loc(zh, en):
    return zh if ZH else en


def shape(points, col, al=1):
    path = s.Path()
    path.moveTo(*points[0])
    for v in points[1:]:
        path.lineTo(*v)
    path.close()
    C.drawPath(path, p(col, al))


def roc(x, y, w, h, r, fill):
    rect(x, y + 27, w, h, r, "100C17", 0.19 if DARK else 0.12, 0, 30)
    rect(x, y, w, h, r, fill)
    rect(x, y, w, h, r, TEXT, 0.13, 1.7)


def button(x, y, w, h, caption, press, after):
    push = sm(F, press - 4, press) * (1 - sm(F, press, press + 6))
    q = sm(F, press, press + 6)
    C.save()
    zoom(x + w * 0.5, y + h * 0.5, 1 + 0.035 * sm(F, press - 16, press - 7) - 0.087 * push)
    rect(x, y, w, h, h / 2, ACC)
    label(after if q > 0.4 else caption, x + w * 0.5, y + h * 0.5 + 13, 36, w - 74, ON_ACC, 690, 1, "c")
    C.restore()
    cursor(x + w - 38, y + 0.61 * h, press, 1)


def cursor(x, y, k, scale=1):
    v = sm(F, k - 34, k - 6)
    al = sm(F, k - 36, k - 26) * (1 - sm(F, k + 8, k + 19))
    x = x + (1 - v) * 297
    y = y + (1 - v) * 143 - 73 * sin(v * pi)
    if 0 <= F - k < 15:
        ell(x, y, 12 + 81 * e(F, k, k + 16), ACC, 1 - lin(F, k, k + 15), 3)
    if al:
        layer(al)
        pointer(x, y, scale * (1 - 0.18 * sm(F, k - 4, k) * (1 - sm(F, k, k + 6))))
        C.restore()


def backdrop(t):
    C.clear(c(BASE))
    glow(1500 + 100 * sin(t), 192, 1620, ACC, 0.135 if DARK else 0.098, 0.72)
    glow(100, 938, 1230, ACC, 0.083 if DARK else 0.068, 0.7)


def chrome():
    # Keep concept labels outside all moving UI layers.
    rect(93, 75, 13, 28, 5, ACC)
    rect(113, 82, 13, 21, 5, ACC)
    label(B["brand"], 147, 103, 35, 365, TEXT, 760)
    label(B["feature"], 1820, 102, 30, 755, MUTE, 620, 1, "r")
    msg = {
        "concept": loc("概念演示   /   示例数据", "CONCEPT PREVIEW   /   SAMPLE DATA"),
        "beta": loc("测试版", "BETA"),
        "live": loc("产品演示", "PRODUCT DEMO"),
    }[B["status"]]
    label(msg, 95, 1006, 24, 850, MUTE, 500 if ZH else 0, 1, "l", 21, 0.048)
    pos = (F - Scene["start"]) / (Scene["end"] - Scene["start"])
    for i in range(len(SCENES)):
        x = 1816 - (len(SCENES) - 1 - i) * 40
        rect(x - 30, 992, 31, 5, 2, TEXT, 0.14)
        if i <= Scene["index"]:
            rect(x - 30, 992, 31 if i < Scene["index"] else 31 * pos, 5, 2, ACC)


@functools.lru_cache(1)
def sunset():
    # A procedurally composed travel print with colored paper grain.
    global C
    old = C
    surf = s.Surface(1920, 1080)
    C = surf.getCanvas()
    grad(0, 0, 1920, 1080, 0, ["884877", "EC7169", "FFB261", "FFDF8F", "FFAB5D", "EC5960", "733C63"])
    glow(1180, 404, 690, "FFB140", 0.7, 0.78)
    ell(1305, 349, 199, "FFE19A")
    rng = np.random.default_rng(295)
    for j in range(47):
        x = float(rng.uniform(25, 1910))
        y = float(rng.uniform(70, 535))
        line(
            x,
            y,
            x + float(rng.uniform(15, 274)),
            y,
            "FFE6A1",
            float(rng.uniform(0.08, 0.43)),
            float(rng.uniform(1, 4)),
        )

    def hills(pts, col):
        path = s.Path()
        path.moveTo(0, 1080)
        path.lineTo(0, pts[0][1])
        for a, b in zip(pts, pts[1:]):
            dx = (b[0] - a[0]) * 0.42
            path.cubicTo(a[0] + dx, a[1], b[0] - dx, b[1], *b)
        path.lineTo(1920, 1080)
        path.close()
        C.drawPath(path, p(col))

    hills(
        [
            (0, 370),
            (230, 446),
            (388, 429),
            (722, 513),
            (922, 494),
            (1238, 552),
            (1570, 477),
            (1780, 498),
            (1920, 410),
        ],
        "EE5D51",
    )
    hills(
        [
            (0, 452),
            (215, 492),
            (382, 562),
            (540, 531),
            (937, 621),
            (1223, 589),
            (1500, 572),
            (1812, 458),
            (1920, 446),
        ],
        "BE4757",
    )
    hills(
        [
            (0, 531),
            (226, 627),
            (434, 606),
            (761, 676),
            (1112, 623),
            (1305, 654),
            (1519, 571),
            (1740, 559),
            (1920, 501),
        ],
        "783F65",
    )
    grad(0, 685, 1920, 395, 0, ["FFAC6B", "EF6F61", "8D455E"])
    for j in range(195):
        y = float(rng.uniform(689, 1078))
        z = (y - 685) / 393
        x = float(rng.normal(1305, 56 + 196 * z))
        line(
            x,
            y,
            x + float(rng.uniform(13, 92)),
            y,
            "FFDF87",
            float(rng.uniform(0.18, 0.96)),
            float(rng.uniform(1.5, 5.5)),
        )
    hills(
        [(0, 639), (126, 700), (396, 756), (772, 877), (1090, 1006), (1724, 1160), (1920, 1260)],
        "582F57",
    )
    hills([(0, 784), (199, 816), (470, 870), (789, 1010), (1060, 1143), (1920, 1190)], "2D2248")
    shape([(1920, 634), (1522, 766), (1305, 796), (1920, 796)], "532E56")
    shape(
        [(1920, 801), (1717, 882), (1630, 919), (1412, 947), (1159, 1055), (1020, 1080), (1920, 1080)],
        "2D2248",
    )
    for x, y, z in [(490, 203, 1.06), (540, 260, 0.7), (640, 234, 0.54)]:
        bird = s.Path()
        bird.moveTo(x - 35 * z, y - 11 * z)
        bird.quadTo(x - 7 * z, y - 11 * z, x, y + 5 * z)
        bird.quadTo(x + 10 * z, y - 19 * z, x + 34 * z, y - 18 * z)
        C.drawPath(bird, p("44213E", 0.94, z * 5))
    pix = surf.makeImageSnapshot().toarray(colorType=s.ColorType.kRGBA_8888_ColorType)
    grain = rng.normal(0, 3.8, (1080, 1920, 1)).astype(np.int16)
    pix[:, :, :3] = np.clip(pix[:, :, :3].astype(np.int16) + grain, 0, 255)
    C = old
    return s.Image.fromarray(pix, colorType=s.ColorType.kRGBA_8888_ColorType).withDefaultMipmaps()


def clockface(t, cx, cy, r):
    C.save()
    C.translate(cx, cy)
    C.scale(r / 370, r / 370)
    ell(0, 24, 364, "2B1308", 0.06)
    ell(0, 0, 366, SWATCH)
    ell(0, 0, 366, ACC, 0.25, 2)

    def ray(angle, r1, r2, width, col, opacity=1):
        a = angle * pi / 30
        line(r1 * sin(a), -r1 * cos(a), r2 * sin(a), -r2 * cos(a), col, opacity, width)

    finish = 50 + 10 * sm(t, 0, 2.4)
    C.drawArc(R(-236, -236, 472, 472), 180, 6 * (finish - 45), False, p(ACC, 0.17, 90))
    for j in range(60):
        ray(j, 312 if j % 5 else 299, 325, 4 if j % 5 else 7, ACC, 0.37 if j % 5 else 0.91)
    for j in (3, 6, 9, 12):
        a = j * pi / 6
        label(str(j), 254 * sin(a), -254 * cos(a) + 17, 48, 97, TEXT, 745, 1, "c")
    ray(finish, 0, 155, 20, TEXT)
    ray(finish * 12, 0, 222, 14, TEXT)
    ray(10 + t * 4, -59, 285, 6, "FA6D36")
    ell(0, 0, 21, "FA6D36")
    ell(0, 0, 8, SWATCH)
    C.restore()


def orbit(t, x, y, r):
    from glass import glass

    pad = r * 1.49
    a, b = max(0, math.floor(x - pad)), max(0, math.floor(y - pad))
    w, h = min(W, math.ceil(x + pad)) - a, min(H, math.ceil(y + pad)) - b
    sc = min(1, C.getTotalMatrix().getMaxScale())
    if sc <= 0:
        sc = 1
    if w <= 2 or h <= 2:
        return
    rgba = glass(
        max(2, round(w * sc)),
        max(2, round(h * sc)),
        t,
        (x - a) * sc,
        (y - b) * sc,
        r * sc,
        0.37 + 0.22 * sin(0.84 * t),
        0.38 * cos(0.81 * t),
        0.42 + 0.79 * t,
        2 if sc > 0.82 else 1,
        int(ACC, 16),
        allow_native_glass=NATIVE_GLASS,
    )
    img = s.Image.fromarray(rgba, colorType=s.ColorType.kRGBA_8888_ColorType)
    C.drawImageRect(img, R(a, b, w, h), AA)


def signal(t):
    C.clear(c(INK))
    glow(1200, 578, 1080, ACC, 0.26, 0.67)
    for j in range(49):
        phi = t * 0.68 + j * 0.047
        path = s.Path()
        path.moveTo(-35, 629 + 165 * sin(phi))
        path.cubicTo(
            431, 582 + 561 * sin(phi - 1.15), 622, 340 - 754 * sin(phi), 935, 530 + 213 * cos(phi)
        )
        path.cubicTo(
            1291, 602 + 599 * sin(phi + 0.27), 1440, 329 - 630 * cos(phi), 1950, 488 + 270 * cos(phi)
        )
        C.drawPath(
            path,
            p(
                blend(ACC, WHITE, 0.49 * (0.5 + 0.5 * sin(phi))),
                0.3 + 0.63 * ((j % 7) == 0),
                3.1 if j % 7 == 0 else 1.6,
            ),
        )
    for j in range(5):
        x = 316 + j * 341
        y = 594 + sin(t + j * 0.65) * 180
        ell(x, y, 7, ACC)
        ell(x, y, 23, ACC, 0.5, 1.3)


@functools.lru_cache(6)
def still(path):
    im = s.Image.open(path)
    if im is None:
        raise ValueError("Cannot decode local visual")
    return im.withDefaultMipmaps()


def asset(which):
    ref = MEDIA.get(str(Scene["index"]) + ":" + which)
    if ref is None:
        return None
    if ref["kind"] == "image":
        return still(ref["file"])
    n = F - Scene["start"]
    return s.Image.open(str(Path(ref["file"]) / ("%04d.jpg" % n)))


def visual(x, y, w, h, r=0, which="media", cover=True):
    im = asset(which)
    C.save()
    clip(x, y, w, h, r)
    if im:
        z = (max if cover else min)(w / im.width(), h / im.height())
        a = im.width() * z
        b = im.height() * z
        C.drawImageRect(im, R(x + (w - a) / 2, y + (h - b) / 2, a, b), AA)
    else:
        C.translate(x, y)
        z = max(w / 1920, h / 1080)
        C.translate((w - 1920 * z) * 0.5, (h - 1080 * z) * 0.5)
        C.scale(z, z)
        if B.get("art") == "sunset":
            C.drawImageRect(sunset(), FULL, AA)
        elif B.get("art") == "clock":
            clockface(F / 30, 960, 540, 435)
        elif B.get("art") == "orbit":
            C.clear(c(INK))
            glow(1080, 564, 983, ACC, 0.26, 0.7)
            orbit(F / 30, 960, 540, 371)
        else:
            signal(F / 30)
    C.restore()


def hook(s0, t, u):
    backdrop(t)
    C.save()
    q = e(t, -0.5, 1.55)
    if B.get("art") == "clock" and "media" not in s0:
        clockface(t * 0.5, 1450 + 425 * (1 - q), 536, 355 + 25 * u)
    elif B.get("art") == "orbit" and "media" not in s0:
        orbit(F / 30, 1470 + 226 * (1 - q), 540, 308 + 199 * (1 - q) + u * 20)
    elif B.get("art") == "sunset" and "media" not in s0:
        C.translate(1450 + 356 * (1 - q), 538)
        C.rotate(-8 + t * 1.25)
        for j, col in enumerate(["2D2248", "783F65", "EE5D51", "FBA563", "FFE19A"]):
            C.save()
            C.rotate((j - 2) * 9 * e(t, -0.4 + j * 0.06, 1.6))
            C.translate(0, 15 * (j - 2))
            roc(-323, -394, 646, 788, 38, WHITE)
            rect(-302, -373, 604, 545, 24, col)
            if j == 4:
                visual(-302, -373, 604, 545, 24)
                label(s0.get("caption", "01   /   SUNSET"), -271, 289, 32, 420, INK, 0)
                for k, h in enumerate(["FFE19A", "FBA563", "EE5D51", "783F65", "2D2248"]):
                    ell(106 + k * 35, 276, 15, h)
            C.restore()
    else:
        C.translate(200 * (1 - q), 0)
        C.rotate(-4 + u * 3, 1570, 540)
        if "media" in s0 and s0.get("fit") == "contain":
            visual(1080, 145, 757, 790, 25, cover=False)
        else:
            visual(1110, 111, 1030, 862, 188)
    C.restore()
    for j, key in enumerate(("title", "subtitle")):
        a = e(t, -0.6 if not j else 0.78, 1.12 + j)
        y = (505 if not j else 666) + 85 * (1 - a)
        label(
            s0[key],
            120,
            y,
            150 if not j else 131,
            913,
            TEXT if not j else (ACC if contrast(ACC, BASE) > 3.5 else TEXT),
            760,
            a,
            "l",
            64,
        )
    label(B["brand"] + "    /    " + B["feature"], 126, 308, 32, 816, MUTE, 625, q)


def canvas(s0, t, u):
    backdrop(t)
    C.save()
    q = e(t, -0.2, 1.16)
    C.translate(0, 121 * (1 - q))
    zoom(960, 540, 0.935 + 0.065 * q + 0.025 * u, -1.55 + 1.55 * sm(t, 0, 5))
    roc(168, 179, 1584, 722, 48, SWATCH)
    visual(214, 226, 877, 628, 27, cover=s0.get("fit", "cover") == "cover")
    label(s0["title"], 1151, 450, 61, 524, TEXT, 710)
    label(s0["subtitle"], 1155, 528, 32, 516, MUTE, 550)
    button(1151, 650, 423, 106, s0["button"], s0["at"]["click"], s0["done"])
    C.restore()
    chrome()


def sample(s0, t, u):
    backdrop(t)
    chrome()
    label(s0["title"], 128, 226, 68, 1620, TEXT, 710)
    colors = s0["colors"]
    pts = s0["points"]
    n = len(colors)
    im = asset("media") or sunset()
    sc = min(1080 / im.width(), 607.5 / im.height())
    w, h = im.width() * sc, im.height() * sc
    x, y = 667 - w / 2, 597 - h / 2
    roc(x, y, w, h, 31, SWATCH)
    C.save()
    clip(x, y, w, h, 31)
    C.drawImageRect(im, R(x, y, w, h), AA)
    C.restore()
    gw = 530
    gh = (607.5 - 14 * (n - 1)) / n
    for j, (col, (a, b)) in enumerate(zip(colors, pts)):
        key = s0["at"]["pick" + str(j)]
        z = e(F, key - 2, key + 9)
        dx = 1263
        dy = 293 + j * (gh + 14)
        rect(dx, dy, gw, gh, 20, TEXT, 0.076)
        if z == 0:
            continue
        bx = x + a * w
        by = y + b * h
        ell(bx, by, z * 26, "120D15", 0.25)
        ell(bx, by, z * 21, col)
        ell(bx, by, z * 21, WHITE, z, 5)
        ell(bx, by, 26 + (1 - z) * 28, WHITE, 1 - z, 3)
        C.save()
        zoom(dx + gw / 2, dy + gh / 2, 0.87 + 0.13 * z)
        fg = "101114" if bright(col) > 0.175 else WHITE
        dx += 44 * (1 - z)
        rect(dx, dy, gw, gh, 20, col, z)
        label("%02d" % (j + 1), dx + 41, dy + gh * 0.5 + 10, 28, 100, fg, 0, 0.79 * z)
        label("#" + col, dx + gw - 41, dy + gh * 0.5 + 14, 39, gw - 140, fg, 0, z, "r")
        C.restore()
    prev = (x + 102, y + 94)
    for j, (a, b) in enumerate(pts):
        k = s0["at"]["pick" + str(j)]
        z = sm(F, k - 12, k)
        dest = x + a * w, y + b * h
        cur = (mix(prev[0], dest[0], z), mix(prev[1], dest[1], z) - 22 * sin(pi * z))
        if F <= k:
            break
        prev = dest
    if F < k + 14:
        pointer(cur[0] + 10, cur[1] + 10, 0.85)


def prompt(s0, t, u):
    backdrop(t)
    a = e(t, -0.15, 1.25)
    C.save()
    perspective(0.72 * (1 - u))
    zoom(916, 563, 0.91 + 0.09 * a + 0.044 * u, -1.15 + 1.15 * u)
    label(s0["title"], 254, 308, 73, 1398, TEXT, 720, a)
    roc(228, 378 + 68 * (1 - a), 1464, 436, 50, SWATCH)
    words = s0["input"]
    n = sum(F >= s0["at"]["key" + str(i)] for i in range(len(words)))
    size = min(59, 59 * 1311 / length(words, 59, 550))
    if size < 32:
        raise ValueError("Shorten prompt")
    label(words[:n], 312, 552, size, 1325, TEXT, 550)
    if F < s0["at"]["click"]:
        rect(321 + length(words[:n], size, 550), 553 - size * 0.82, 5, size * 0.94, 2, ACC)
    plus(341, 704, 0.6, TEXT, 18)
    label(B["brand"], 407, 717, 39, 615, MUTE, 640)
    button(1240, 650, 369, 108, s0["button"], s0["at"]["click"], s0["done"])
    C.restore()
    chrome()


def choices(s0, t, u):
    backdrop(t)
    C.save()
    zoom(960, 535, 1 + 0.026 * u)
    a = e(t, -0.15, 1.2)
    label(s0["title"], 960, 237 + 58 * (1 - a), 72, 1582, TEXT, 725, a, "c")
    opts = s0["options"]
    i0 = s0["selected"]
    at = s0["at"]["click"]
    h = min(161, 596 / len(opts))
    y0 = 576 - len(opts) * h * 0.5
    for j, (name, sub) in enumerate(opts):
        k = s0["at"]["row" + str(j)]
        v = e(F, k - 3, k + 10)
        y = y0 + j * h
        active = sm(F, at - 2, at + 5) if j == i0 else 0
        C.save()
        C.translate(0, (1 - v) * 37)
        rect(303, y, 1314, h - 16, 32, blend(SWATCH, ACC, active), v)
        rect(303, y, 1314, h - 16, 32, TEXT, 0.15 * v, 1.6)
        mid = y + h * 0.5 - 8
        fg = blend(TEXT, ON_ACC, active)
        label("%02d" % (j + 1), 377, mid + 11, 30, 76, fg, 0, 0.64 * v)
        label(name, 495, mid + 17, 50, 587, fg, 695, v)
        label(sub, 1384, mid + 12, 34, 254, fg, 560, 0.93 * v, "r")
        ell(1517, mid, 27, fg, v, 2.5)
        if active:
            tick(1517, mid, 26, fg, active)
        C.restore()
    cursor(1523, y0 + (i0 + 0.5) * h - 4, at)
    C.restore()
    chrome()


def console(s0, t, u):
    backdrop(t)
    iscli = s0["type"] == "terminal"
    at = s0["at"]
    q = e(t, -0.17, 1.2)
    C.save()
    zoom(960, 553, 0.92 + 0.08 * q + 0.049 * u, -0.92 + 0.92 * sm(t, 0, 4))
    roc(232, 162, 1456, 758, 39, "141721")
    for j, col in enumerate(("F47874", "EAB861", "79CFAC")):
        ell(293 + j * 37, 224, 11, col)
    label(s0["title"], 960, 237, 33, 777, "D9DAE5", 610, 1, "c")
    line(232, 286, 1688, 286, "454855", 0.7)
    y = 381
    if iscli:
        text = s0["command"]
        n = sum(F >= at["key" + str(i)] for i in range(len(text)))
        size = min(49, 1245 * 49 / length(text, 49, 0))
        if size < 32:
            raise ValueError("Use a shorter command")
        tx(">", 311, y, 45, "88E6BB", 0)
        label(text[:n], 367, y, size, 1265, "F7F7FB", 0)
        if F < at["click"]:
            rect(372 + length(text[:n], size, 0), y - size * 0.78, 20, size * 0.9, 2, "91E6C3")
        y += 96
    lines = s0["lines"]
    gap = min(78, (838 - y) / max(1, len(lines) - 1))
    for j, txt in enumerate(lines):
        f = at["row" + str(j)]
        v = e(F, f - 2, f + 8)
        yy = y + j * gap + 19 * (1 - v)
        if iscli:
            col = "82EAC3" if j == len(lines) - 1 else ("FFAE8B" if j == 1 else "C2CCDF")
            label(txt, 312, yy, 42, 1288, col, 0, v)
        else:
            label(str(j + 1), 322, yy, 28, 60, "7D829A", 0, v)
            label(txt, 416, yy, 42, 763, ("D8E9F6" if j in (0, len(lines) - 1) else "FFD3A3"), 0, v)
            import re

            m = re.search(r"#([a-fA-F0-9]{6})", txt)
            if m and length(txt, 42, 0) < 556:
                rect(1002, yy - 36, 39, 39, 9, m.group(1), v)
    if not iscli:
        button(1196, 713, 390, 108, s0["button"], at["click"], s0["done"])
    C.restore()
    chrome()


def focus(s0, t, u):
    backdrop(t)
    chrome()
    label(s0["title"], 960, 206, 61, 1560, TEXT, 720, 1, "c")
    im = asset("media")
    q = s0["target"]
    k = s0["at"]["click"]
    mag = max(1, min(2.3, float(s0.get("zoom", 1.55))))
    easing = sm(F, s0["start"] + 5, k - 7) * (1 - sm(F, k + 12, s0["end"] - 2))
    w, h = 1520, 622
    x, y = 200, 247
    scale = min(w / im.width(), h / im.height())
    iw = im.width() * scale
    ih = im.height() * scale
    ox = x + (w - iw) / 2
    oy = y + (h - ih) / 2
    tx0, ty0, tw, th = ox + q[0] * iw, oy + q[1] * ih, q[2] * iw, q[3] * ih
    cx, cy = tx0 + tw / 2, ty0 + th / 2
    z = 1 + (mag - 1) * easing
    # The target stays inside the viewport while the rest of the UI pans around it.
    dx = max(w / 2 - (ox + iw - x - w / 2) * z, min(-w / 2 + (x + w / 2 - ox) * z, (960 - cx) * z))
    dy = max(ih / 2 - ih * z / 2, min(ih * z / 2 - ih / 2, (y + h / 2 - cy) * z))
    dx = (960 - cx) * (z - 1) if iw * z < w else dx
    dx = dx * sm(easing, 0, 0.55)
    dy = dy * sm(easing, 0, 0.55)
    mx = 960 + (cx - 960) * z + dx
    my = y + h / 2 + (cy - y - h / 2) * z + dy
    roc(x, y, w, h, 25, SWATCH)
    C.save()
    clip(x, y, w, h, 25)
    C.translate(dx, dy)
    zoom(960, y + h * 0.5, z)
    C.drawImageRect(im, R(ox, oy, iw, ih), AA)
    if "after" in s0 and F >= k:
        other = asset("after")
        if abs(other.width() / other.height() - im.width() / im.height()) > 0.015:
            raise ValueError("Before / after aspect ratios must match")
        layer(sm(F, k, k + 6))
        C.drawImageRect(other, R(ox, oy, iw, ih), AA)
        C.restore()
    alpha = sm(F, s0["start"], k - 16) * (1 - sm(F, k + 4, k + 15))
    rect(tx0 - 6, ty0 - 6, tw + 12, th + 12, 10, WHITE, alpha, 6 / z)
    rect(tx0 - 6, ty0 - 6, tw + 12, th + 12, 10, ACC, alpha, 3 / z)
    C.restore()
    cursor(mx + min(14, tw * 0.2), my + min(10, th * 0.2), k, 0.88)
    label(s0["subtitle"], 960, 939, 36, 1380, MUTE, 600, 1, "c")


def compare(s0, t, u):
    backdrop(t)
    chrome()
    label(s0["title"], 960, 207, 67, 1562, TEXT, 735, 1, "c")
    x = 249
    y = 253
    w = 1422
    h = 642
    a, b = asset("media"), asset("after")
    if abs(a.width() / a.height() - b.width() / b.height()) > 0.015:
        raise ValueError("Comparison needs aligned source images")
    ratio = min(w / a.width(), h / a.height())
    w = a.width() * ratio
    h = a.height() * ratio
    x = 960 - w / 2
    y = 571 - h / 2
    roc(x, y, w, h, 23, SWATCH)
    v = sm(F, s0["at"]["sliding"], s0["at"]["stop"])
    d = x + w * (0.78 - 0.58 * v)
    C.save()
    clip(x, y, w, h, 23)
    C.drawImageRect(b, R(x, y, w, h), AA)
    C.save()
    C.clipRect(R(x, y, d - x, h))
    C.drawImageRect(a, R(x, y, w, h), AA)
    C.restore()
    line(d, y, d, y + h, WHITE, 1, 5)
    C.restore()
    ell(d, y + h * 0.5, 42, "111216", 0.9)
    ell(d, y + h * 0.5, 42, WHITE, 1, 3)
    for i in (-1, 1):
        mx = d + i * 21
        my = y + h * 0.5
        line(mx, my, mx - i * 12, my - 12, WHITE, 1, 3.5)
        line(mx, my, mx - i * 12, my + 12, WHITE, 1, 3.5)
    if F < s0["at"]["stop"] + 8:
        pointer(d + 5, y + h * 0.5 + 16, 0.83)
    for txt, px in [(s0["left"], x + 129), (s0["right"], x + w - 129)]:
        rect(px - 104, y + 25, 208, 63, 32, "111216", 0.85)
        label(txt, px, y + 67, 30, 172, WHITE, 620, 1, "c")


def reveal(s0, t, u):
    if B.get("art") == "orbit" and str(Scene["index"]) + ":media" not in MEDIA and "palette" not in s0:
        C.clear(c(INK))
        q = snap(t, 0.16, 2.68)
        a = e(t, 0.98, 2.73)
        glow(450, 559, 1292, ACC, 0.24, 0.84)
        orbit(F / 30, 785 - 380 * q, 598 - 58 * q, 810 - 565 * q)
        label(s0["title"], 814 + 125 * (1 - a), 566, 158, 987, PAPER, 764, a, "l", 66)
        label(s0["subtitle"], 823, 703, 39, 965, PAPER, 600, a, "l", 28, 0.06)
        return
    C.save()
    zoom(960, 540, 1.1 - 0.1 * e(t, 0, 3) + 0.02 * u)
    visual(0, 0, W, H)
    C.restore()
    rect(0, 0, W, H, 0, "080811", 0.31)
    q = e(t, -0.14, 1.12)
    z = e(t, 0.75, 1.82)
    label(s0["title"], 960, 579 + 110 * (1 - q), 228, 1580, WHITE, 770, q, "c", 72)
    label(s0["subtitle"], 960, 707 + 41 * (1 - z), 42, 1520, WHITE, 600, z, "c", 29, 0.065)
    if "palette" in s0:
        n = len(s0["palette"])
        for i, clr in enumerate(s0["palette"]):
            k = s0["at"]["swatch" + str(i)]
            j = e(F, k - 2, k + 10)
            x = 960 + (i - (n - 1) / 2) * 92
            ell(x, 827 + 41 * (1 - j), 34 * j, clr, j)
            ell(x, 827 + 41 * (1 - j), 34 * j, WHITE, 0.84 * j, 3)


def result(s0, t, u):
    backdrop(t)
    a = e(t, -0.08, 1.5)
    C.save()
    C.translate(-178 * (1 - a), 0)
    zoom(611, 540, 0.92 + 0.08 * a + 0.035 * u, -3 + 3 * a)
    roc(105, 211, 949, 666, 40, SWATCH)
    visual(129, 235, 901, 618, 24, cover=s0.get("fit", "cover") == "cover")
    C.restore()
    chrome()
    a = e(t, 0.36, 1.42)
    x = 1153
    ell(x + 33, 302, 33, ACC, a)
    tick(x + 33, 302, 32, ON_ACC, a)
    label(s0["title"], x + 97, 327 + 36 * (1 - a), 65, 572, TEXT, 732, a, "l", 39)
    b = e(t, 0.82, 1.94)
    label(s0["subtitle"], x, 418, 39, 653, MUTE, 545, b)
    for j, (name, val) in enumerate(s0["rows"]):
        k = s0["at"]["row" + str(j)]
        n = e(F, k - 2, k + 10)
        y = 554 + j * 99 + 27 * (1 - n)
        line(x, y - 63, 1810, y - 63, TEXT, 0.22 * n, 1.4)
        label(name, x, y, 35, 310, MUTE, 540, n)
        label(val, 1805, y, 42, 300, TEXT, 692, n, "r")


def ending(s0, t, u):
    q = e(t, -0.04, 1)
    a = e(t, 0.44, 1.6)
    C.clear(c(BASE if not B.get("logo") else WHITE))
    col = TEXT if not B.get("logo") else INK
    if B.get("logo"):
        im = still(MEDIA["logo"]["file"])
        sc = min(850 / im.width(), 344 / im.height())
        w, h = im.width() * sc, im.height() * sc
        C.drawImageRect(im, R(960 - w / 2, 456 - h / 2 + 81 * (1 - q), w, h), AA)
    else:
        label(B["brand"], 960, 515 + 98 * (1 - q), 181, 1470, col, 780, q, "c", 80)
    label(B["cta"], 960, 662 + 60 * (1 - a), 58, 1552, col, 560, a, "c", 36)
    status = {
        "concept": loc("概念演示", "Concept preview"),
        "beta": loc("测试版", "Beta"),
        "live": B["feature"],
    }[B["status"]]
    label(status, 960, 790, 32, 1350, col, 540, a * 0.79, "c", 27, 0.024)


SCENE_FUNCS = {
    "hook": hook,
    "canvas": canvas,
    "prompt": prompt,
    "terminal": console,
    "choices": choices,
    "sample": sample,
    "code": console,
    "reveal": reveal,
    "result": result,
    "end": ending,
    "focus": focus,
    "compare": compare,
}


# Additional cinematic layouts. The same timebase drives glass, cursor and film.
@functools.lru_cache(3)
def poster(style):
    if style == 1:
        return sunset()
    surf = s.Surface(1920, 1080)
    ctx = surf.getCanvas()
    rng = np.random.default_rng(137 + style)
    sky = ["092343", "356DA6", "ACD1DE"] if not style else ["1D4745", "92B6A0", "FCE0AE"]
    ctx.drawPaint(s.Paint(Shader=s.GradientShader.MakeLinear([(0, 0), (0, 880)], [c(v) for v in sky])))
    ctx.drawCircle(955, 332, 148 if not style else 196, p("FCEFBE", 0.88))
    for i in range(175):
        x, y = rng.uniform(80, 1850), rng.uniform(20, 590)
        ctx.drawCircle(x, y, rng.uniform(0.4, 2.6), p("FFF6E9", 0.65))
    for j, color in enumerate(
        ["588CB0", "365F91", "25426A", "152C54", "091C35"]
        if not style
        else ["7D9E82", "4B8070", "2D5952", "163D3C", "0D2628"]
    ):
        path = s.Path()
        path.moveTo(-1, 1081)
        for i in range(0, 1926, 5):
            y = (
                470
                + 100 * j
                + 88 * sin(i * 0.005 + j * 1.9)
                + 24 * sin(i * 0.015 - j)
                + 9 * cos(i * 0.053 + j)
                + rng.uniform(-6, 6)
            )
            path.lineTo(i, y)
            if style and j > 0:
                z = rng.uniform(6, 36) * j
                tree = s.Path()
                tree.moveTo(i - z * 0.14, y + 10)
                tree.lineTo(i, y - z)
                tree.lineTo(i + z * 0.14, y + 10)
                ctx.drawPath(tree, p(color))
        path.lineTo(1924, 1081)
        path.close()
        ctx.drawPath(path, p(color))
    pix = surf.makeImageSnapshot().toarray(colorType=s.ColorType.kRGBA_8888_ColorType)
    pix[:, :, :3] = np.clip(pix[:, :, :3].astype(np.int16) + rng.normal(0, 3, (1080, 1920, 1)), 0, 255)
    return s.Image.fromarray(pix, colorType=s.ColorType.kRGBA_8888_ColorType).withDefaultMipmaps()


def landscape(x, y, w, h, style=1, r=0, u=0):
    C.save()
    clip(x, y, w, h, r)
    z = max(w / 1920, h / 1080) * (1.04 + 0.055 * u)
    cx = 0.61 if style == 1 else 0.5
    left = max(x + w - 1920 * z, min(x, x + w / 2 - 1920 * cx * z))
    C.drawImageRect(poster(style), R(left, y + h / 2 - 540 * z, 1920 * z, 1080 * z), AA)
    C.restore()


def iris(x, y, r, t):
    C.save()
    C.translate(x, y)
    C.scale(r / 500, r / 500)
    glow(0, 0, 730, "49618A", 0.24)
    for rr, col in [
        (504, "222634"),
        (502, "D6C8B6"),
        (498, "4F576C"),
        (485, "12151D"),
        (461, "242C38"),
        (453, "04060C"),
        (398, "101827"),
        (390, "01040D"),
    ]:
        ell(0, 0, rr, col)
    for j in range(180):
        a = j * pi / 90 + 0.17 * t
        l = 19 if j % 10 == 0 else 8 if j % 5 == 0 else 4
        line(
            478 * cos(a),
            478 * sin(a),
            (478 - l) * cos(a),
            (478 - l) * sin(a),
            PAPER,
            0.8 if l > 5 else 0.3,
            2,
        )
    for j in range(9):
        ell(0, 0, 406 + 5 * j, "394155", 0.58, 1.5)
    for j in range(10):
        C.rotate(36)
        glow(0, -494, 174, "F7D8BE", 0.5 * max(0, cos(j * 0.6 + 0.68 * t)), 0.055)
    C.save()
    clip(-388, -388, 776, 776, 388)
    glow(122, -167, 520, "004D6E", 0.8)
    glow(-236, 329, 436, "FF8967", 0.42)
    for j in range(12):
        a = j * pi / 6 + 0.38 * t
        b = a + 0.514
        k = 148 + 34 * cos(1.4 * t)
        shape(
            [
                (k * cos(a), k * sin(a)),
                (k * cos(b), k * sin(b)),
                (480 * cos(b + 1.12), 480 * sin(b + 1.12)),
                (480 * cos(a + 1.12), 480 * sin(a + 1.12)),
            ],
            blend("061021", "344763", 0.48 + 0.46 * cos(a)),
            0.73,
        )
    ell(0, 0, 148 + 34 * cos(1.4 * t), "03060E")
    for r0, col in [
        (386, "708595"),
        (360, "020714"),
        (354, "6DA5B7"),
        (326, "6B5B89"),
        (292, "AAA7AA"),
        (288, "131A2A"),
        (198, "A3826F"),
    ]:
        ell(0, 0, r0, col, 0.54 if r0 > 300 else 0.34, 2)
    for q in range(3):
        C.save()
        C.rotate(-36 + 18 * q + 13 * t)
        glow(-69, -286 + 34 * q, 245, "FFE5CC" if q == 0 else "7BDAF2", 0.54 / (q + 1), 0.14)
        C.restore()
    glow(56, 70, 250, "62375D", 0.29)
    glow(96 * cos(t), 72 * sin(t), 72, ACC, 0.8)
    glow(96 * cos(t), 72 * sin(t), 27, PAPER, 1)
    glow(96 * cos(t), 72 * sin(t), 200, ACC, 0.54, 0.026)
    C.restore()
    C.restore()


def cinema(d, t, u):
    kind = d.get("layout", d["type"])
    q = e(t, -0.15, 1.35)
    v = e(t, 0.64, 1.8)
    title = d["title"]
    sub = d.get("subtitle", "")
    C.clear(c(INK))
    if kind == "optic":
        iris(1570 + 180 * (1 - q) - 63 * u, 540, 652 + 183 * (1 - q) - 36 * u, t * 0.71)
        x = 112
        rect(x, 146, 24, 24, 12, ACC)
        label(B["brand"], x + 44, 174, 44, 711, PAPER, 760)
        label(title, x, 523 + 85 * (1 - q), 156, 830, PAPER, 735, q, "l", 65)
        label(sub, x, 736 + 82 * (1 - v), 237, 833, ACC, 765, v, "l", 64)
    elif kind == "gallery":
        glow(954, 451, 1105, ACC, 0.12, 0.52)
        label(title, 960, 182, 92, 1450, PAPER, 700, 1, "c")
        for i in [0, 2, 1]:
            z = e(t, i * 0.18 - 0.2, i * 0.18 + 1.21)
            locked = sm(t, 1.6, 2.12) if i == 1 else 0
            x = 960 + (i - 1) * 673 + 846 * (1 - e(t, -0.1, 1.88))
            y = 600 + 160 * (1 - z)
            C.save()
            zoom(x, y, 0.95 + 0.067 * locked, -4 * (1 - z))
            landscape(x - 307, y - 309, 614, 618, i, 30, u)
            C.save()
            clip(x - 307, y - 309, 614, 618, 30)
            C.drawPaint(
                s.Paint(
                    Shader=s.GradientShader.MakeLinear(
                        [(0, y), (0, y + 310)], [c("111121", 0), c("111121", 0.75)]
                    )
                )
            )
            C.restore()
            label(d["films"][i], x, y + 233, 67, 520, PAPER, 675, 1, "c", 38)
            rect(x - 316, y - 318, 632, 636, 36, ACC, locked, 6)
            if i != 1:
                rect(x - 307, y - 309, 614, 618, 30, INK, 0.24 * sm(t, 1.75, 2.28))
            C.restore()
        for i in range(3):
            rect(885 + 55 * i, 989, 42, 5, 2, ACC if i == 1 else PAPER, 0.88 if i == 1 else 0.27)
    elif kind == "player":
        f = d["at"]["click"]
        k = sm(F, f, f + 8)
        w, h = 1616 + 304 * k, 864 + 216 * k
        landscape((W - w) / 2, (H - h) / 2, w, h, 1, 52 * (1 - k), u)
        C.save()
        clip((W - w) / 2, (H - h) / 2, w, h, 52 * (1 - k))
        C.drawPaint(
            s.Paint(
                Shader=s.GradientShader.MakeLinear(
                    [(0, 0), (1410, 0)],
                    [c("0B0D1B", 0.98 - 0.42 * k), c("0B0D1B", 0.6 - 0.3 * k), c("0B0D1B", 0)],
                )
            )
        )
        C.restore()
        label(sub, 258, 362, 39, 813, PAPER, 565, q)
        label(title, 248, 523 + 94 * (1 - q), 144, 1040, PAPER, 740, q)
        button(259, 624, 346, 106, d["button"], f, d["done"])
        line(259, 852, 1662, 852, PAPER, 0.39, 5)
        line(259, 852, 259 + 215 * k, 852, ACC, 1, 6)
        ell(259 + 215 * k, 852, 12, PAPER)
    elif kind == "iris":
        C.clear(c(ACC))
        k = e(t, 1.42, 3.2)
        rad = 348 + 23 * u + 870 * k
        ell(960, 540, rad, INK)
        for j in (0, 1, 2):
            ell(960, 540, rad + 25 + 25 * j, PAPER, 0.62 - 0.17 * j, 2)
        label(title, 960, 589 + 102 * (1 - q), 201, 1600, PAPER, 760, q, "c", 53)
        label(sub, 960, 707, 45, 1150, ACC, 535, k, "c")
        ell(960, 334, 16, ACC, 1 - k)
    elif kind == "film":
        if str(d["index"]) + ":media" in MEDIA:
            visual(0, 0, W, H)
        else:
            glow(960, 529, 1100, "35537D", 0.54, 0.75)
            iris(960, 477, 415 - 122 * e(t, 0.3, 4), t)
            label(title, 960, 951, 98, 1610, PAPER, 735, q, "c")
    elif kind == "horizon":
        landscape(0, 0, 1920, 1080, 1, 0, 1 - u)
        rect(0, 0, W, 1080, 0, INK, 0.1)
        label(title, 118, 828 + 77 * (1 - q), 159, 1450, PAPER, 730, q)
        label(sub, 128, 922, 47, 1120, PAPER, 600, v)
    elif kind == "screen":
        C.clear(c("0E1118"))
        glow(963, 507, 1159, "D86345", 0.45, 0.54)
        w = 1092 + 846 * (1 - q)
        h = w * 9 / 16
        landscape((W - w) / 2, 483 - h / 2, w, h, 1, 13 * q, u)
        rect((W - w) / 2, 483 - h / 2, w, h, 13 * q, PAPER, 0.32, 2)
        for j in range(6):
            glow(554 + j * 163, 821, 328, "FF8354", 0.105, 0.2)
        label(title, 934, 963, 97, 795, PAPER, 695, q, "r")
        label(sub, 982, 963, 97, 795, ACC, 695, v)
    elif kind == "stripes":
        C.clear(c(PAPER))
        for i in range(20):
            k = sm(t, 0.035 * i, 0.035 * i + 1.36)
            rect(96 * i, 0, 97, H * k, 0, ACC)
            h = 245 * sm(t, 0.6 + i * 0.041, 1.91 + i * 0.041)
            rect(96 * i, H - h, H / 11.2, h, 0, INK)
            if h > 50:
                rect(96 * i + 31, H - h + 22, 29, 19, 4, PAPER, 0.92)
        label(title, 960, 543 + 115 * (1 - q), 300, 1500, ON_ACC, 790, q, "c", 85)
        label(sub, 960, 692, 63, 1405, ON_ACC, 585, v, "c", 35, 0.02)


def draw(f, width=1920):
    global C, F, Scene
    F = f
    Scene = next(a for a in SCENES if a["start"] <= f < a["end"])
    surface = s.Surface(width, width * 9 // 16)
    C = surface.getCanvas()
    C.scale(width / 1920, width / 1920)
    lenf = Scene["end"] - Scene["start"]
    t = (F - Scene["start"]) * Scene["beats"] / lenf
    special = "layout" in Scene or Scene["type"] == "gallery"
    fn = cinema if special else SCENE_FUNCS[Scene["type"]]
    fn(Scene, t, t / Scene["beats"])
    if (
        Scene["index"]
        and not special
        and Scene["type"] in ("end", "canvas", "code", "reveal", "terminal")
    ):
        q = e(F, Scene["start"] - 1, Scene["start"] + 7)
        if q < 1:
            rect(1920 * q, 0, 1920 * (1 - q), 1080, 0, ACC)
    image = surface.makeImageSnapshot()
    if not B.get("portrait"):
        return image
    surface = s.Surface(width * 9 // 16, width)
    C = surface.getCanvas()
    C.scale(width / 1920, width / 1920)
    backdrop(t)
    u = t / Scene["beats"]
    q = e(t, -0.3, 1.15)
    rect(70, 117, 26, 26, 13, ACC)
    label(B["brand"], 116, 148, 50, 835, TEXT, 750)
    line(70, 207, 1010, 207, TEXT, 0.24)
    label(Scene.get("title", B["brand"]), 69, 468 + 54 * (1 - q), 120, 926, TEXT, 750, 1, "l", 38)
    sub = Scene.get("subtitle") or B["feature"]
    label(sub, 73, 576, 57, 927, MUTE, 580)
    # Preserve every pixel of widescreen UI. Reflow the supporting typography.
    C.save()
    clip(36, 665, 1008, 567, 27)
    C.drawImageRect(image, R(36, 665, 1008, 567), AA)
    C.restore()
    rect(36, 665, 1008, 567, 27, TEXT, 0.21, 2)
    for i in range(len(SCENES)):
        a = 944 / len(SCENES)
        rect(69 + i * a, 1323, a - 9, 9, 4, TEXT, 0.18)
        if i <= Scene["index"]:
            rect(69 + i * a, 1323, (a - 9) * (1 if i < Scene["index"] else u), 9, 4, ACC)
    caption = Scene.get("portrait_caption") or (B["cta"] if Scene["type"] == "end" else B["feature"])
    label(caption, 71, 1539, 68, 933, TEXT, 710)
    status = {
        "concept": loc("概念演示", "Concept preview"),
        "beta": loc("公测版", "Beta"),
        "live": loc("产品演示", "Product demo"),
    }[B["status"]]
    label(status, 73, 1643, 44, 929, MUTE, 560)
    return surface.makeImageSnapshot()
