"""Seeded pen, pastel and watercolour illustrations for editable print cards."""

from math import ceil, cos, hypot, pi, sin, tau
from random import Random

import numpy as np
from PIL import Image, ImageDraw


def polar(x, y, r, a):
    return x + r * cos(a), y + r * sin(a)


def curve(a, b, c, d, n=28):
    """A cubic stroke in card coordinates."""
    return [
        tuple(
            s**3 * u + 3 * s * s * t * v + 3 * s * t * t * w + t**3 * z
            for u, v, w, z in zip(a, b, c, d)
        )
        for i in range(n + 1)
        for t in (i / n,)
        for s in (1 - t,)
    ]


class Sketch:
    """Logical units. Keep the paper on its own plate and floating ink transparent."""

    def __init__(self, card, seed, paper=None):
        self.card = card
        self.seed = seed
        self.rng = Random(seed)
        self.scale = 5 if card.w < card.h else 4
        self.size = round(card.w * self.scale), round(card.h * self.scale)
        self.im = Image.new("RGB" if paper else "RGBA", self.size, paper)
        self.pen = ImageDraw.Draw(self.im, "RGBA")
        self.ink, self.paper, self.accent = card.ink, card.paper, card.accent

    def save(self, key, depth=0, grain=5):
        # A mix of fibres at two scales avoids a uniform digital surface.
        if grain:
            w, h = self.size
            rng = np.random.default_rng(self.seed)
            noise = rng.normal(0, grain, (h, w)).astype(np.int16)
            coarse = rng.normal(128, grain * 0.65, (h // 8, w // 8)).astype(np.uint8)
            noise += (
                np.asarray(Image.fromarray(coarse).resize((w, h), Image.Resampling.BICUBIC)).astype(
                    np.int16
                )
                - 128
            )
            pixels = np.asarray(self.im).copy()
            for c in range(3):
                pixels[:, :, c] = np.clip(pixels[:, :, c] + noise, 0, 255)
            self.im = Image.fromarray(pixels)
        card = self.card
        box = (0, 0, card.w, card.h)
        if self.im.mode == "RGBA":
            a, b, c, d = self.im.getbbox()
            self.im = self.im.crop((a, b, c, d))
            box = (a / self.scale, b / self.scale, (c - a) / self.scale, (d - b) / self.scale)
        card.image(key, self.im, box, depth=depth, recipe={"drawing": key, "seed": self.seed})
        card.rules[card.side]["regions"][key] = []

    def points(self, pts, jitter):
        def px(v):
            return round(self.scale * (v + self.rng.uniform(-jitter, jitter)))

        return [(px(x), px(y)) for x, y in pts]

    def line(self, pts, ink, weight=1, jitter=0.22):
        path = []
        for index, (u, v) in enumerate(pts[1:]):
            x, y = pts[index]
            n = max(1, ceil(hypot(x - u, y - v) / 2.6))
            path.extend((x + (u - x) * i / n, y + (v - y) * i / n) for i in range(n))
        path.append(pts[-1])
        self.pen.line(self.points(path, jitter), ink, max(1, round(weight * self.scale)), joint="curve")

    def fill(self, pts, color, edge=None, weight=1, jitter=0.2):
        self.pen.polygon(self.points(pts, jitter), color)
        if edge:
            self.line([*pts, pts[0]], edge, weight, jitter)

    def oval(self, x, y, r, color, edge=None, weight=1, ry=None, a=0, jitter=0.22):
        ry = r if ry is None else ry
        n = max(12, min(160, ceil(3 * r)))
        pts = [
            (x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a))
            for i in range(n)
            for u, v in [(r * cos(i * tau / n), ry * sin(i * tau / n))]
        ]
        self.fill(pts, color, edge, weight, min(jitter, r * 0.12))

    def dot(self, x, y, r, color):
        self.pen.ellipse(tuple(round(v * self.scale) for v in (x - r, y - r, x + r, y + r)), color)

    def star(self, x, y, r, ink, n=4, ratio=0.28, angle=-pi / 2, edge=None):
        self.fill(
            [polar(x, y, r if i % 2 == 0 else r * ratio, angle + pi * i / n) for i in range(2 * n)],
            ink,
            edge,
            1,
        )

    def brush(self, pts, ink, width):
        # Pressure changes along a pen stroke, tapering to both ends.
        left, right = [], []
        for i, (x, y) in enumerate(pts):
            u, v = pts[max(0, i - 1)]
            a, b = pts[min(i + 1, len(pts) - 1)]
            r = (
                width
                * (0.06 + 0.48 * sin(pi * i / (len(pts) - 1)) ** 0.72)
                / max(0.001, hypot(a - u, b - v))
            )
            left.append((x + (b - v) * r, y - (a - u) * r))
            right.append((x - (b - v) * r, y + (a - u) * r))
        self.fill(left + right[::-1], ink, jitter=min(0.19, width / 16))

    def leaf(self, x, y, length, width, angle, ink, vein=None):
        def xy(t, h):
            return x + length * t * cos(angle) - width * h * sin(angle), y + length * t * sin(
                angle
            ) + width * h * cos(angle)

        spine = curve((x, y), xy(0.25, -0.25), xy(0.73, -0.16), xy(1, 0))
        self.brush(spine, ink, width)
        if vein:
            self.line(spine[:-5], vein, 0.51, 0.08)
            for i in (6, 10, 14, 18):
                for s in (1, -1):
                    self.line([spine[i], xy((i + 4) / 28, s * 0.27 - 0.12)], vein, 0.32, 0.09)


def caption(c, key, value, x, y, w, size, ink, angle=0, weight=800, align="left"):
    c.text(key, value, x, y, w, size, ink, weight, align=align, family="ChillRoundF")
    if c.elements and c.elements[-1]["id"] == key:
        c.elements[-1]["rotation"] = angle


def citrus(s, x, y, r):
    red, orange, lemon = "#BD4D17", "#FF8C21", "#FFF4C1"
    s.oval(x, y, r, orange, red, 1.2, jitter=0.5)
    s.oval(x, y, 0.89 * r, lemon, jitter=0.5)
    for j in range(8):
        a = j * pi / 4 + 0.19
        slice_ = [polar(x, y, 0.13 * r, a)] + [polar(x, y, r * 0.78, a + t / 10) for t in range(-3, 4)]
        s.fill(slice_, s.rng.choice(["#FF9F28", "#FF7932", "#FFB62C"]), jitter=0.39)
        for _ in range(4):
            t = a + s.rng.uniform(-0.2, 0.2)
            s.line(
                [polar(x, y, r * 0.36, t), polar(x, y, s.rng.uniform(0.52, 0.72) * r, t)],
                "#FFD864",
                0.72,
            )
    s.oval(x, y, 0.08 * r, lemon)


def soda_paper(c, back):
    s = Sketch(c, 12 + back, c.paper)
    # Gingham and scalloped, torn cream edge.
    for y in range(173, 222, 14):
        s.line([(-2, y), (344, y - 3)], "#F97F524D", 7)
    for x in range(3, 355, 14):
        s.line([(x, 169), (x + 2, 220)], "#EF794B66", 7)
    for x in range(-5, 361, 12):
        s.oval(x, 171, 8, c.paper)
    for _ in range(32):
        x, y = s.rng.uniform(174, 342), s.rng.uniform(2, 174)
        s.oval(x, y, s.rng.uniform(2, 10), "#FFEAC3", "#F6CC7F", 0.8)
    if not back:
        s.oval(243, 104, 92, "#FFD36A", jitter=2.6, ry=98)
        for _ in range(120):
            x, y = polar(243, 104, s.rng.uniform(80, 98), s.rng.random() * tau)
            s.line([(x, y), (x + 6, y - 7)], "#FBB34365", s.rng.uniform(0.3, 1.5))
        for x, y, r in [(157, 24, 8), (182, 8, 3), (108, 25, 5), (310, 80, 8), (26, 28, 4)]:
            s.star(x, y, r, "#FF8137")
        s.brush(curve((22, 96), (60, 86), (100, 98), (141, 83)), "#FF9848", 4)
        s.line([(37, 99), (109, 96), (129, 92)], "#FF9032", 0.9)
    else:
        for y in (85, 118, 151):
            s.line([(23, y), (202, y)], "#BF7246", 0.62)
        s.oval(268, 89, 51, "#FFB94D", c.ink, 1.25)
        s.oval(268, 89, 46, "#FFF9E5")
        for x, y, r in [(223, 23, 8), (312, 33, 6), (217, 144, 6), (319, 133, 9)]:
            s.star(x, y, r, "#FF883A", 5, 0.54)
    s.save("picnic", grain=7)


def orange_soda(c, whole, portrait, detail):
    c.face("front", c.paper)
    soda_paper(c, False)
    caption(c, "wordmark", c.word, 20, 29, 114, 43, "#AF3717", -6)
    caption(c, "character", c.character, 29, 101, 105, 13, c.ink, -3)
    caption(c, "owner", "@name", 26, 123, 111, 23, "#164C49", -3)
    c.text("role", "@title", 28, 155, 108, 9.5, "#164C49", 700, 1)
    c.art(portrait, (145, 14, 199, 202), depth=c.spec["depth"], stroke=9)
    s = Sketch(c, 18)
    for x, y, r in [(155, 52, 6), (319, 25, 10), (303, 11, 4), (163, 39, 3)]:
        s.oval(x, y, r, "#9EE3D8", "#216561", 1.4)
        s.dot(x - r * 0.32, y - r * 0.33, r * 0.22, "#FFF9ED")
    s.leaf(300, 178, 33, 14, -1.22, "#248875", "#FFF7C7")
    s.leaf(293, 170, 33, 14, -2.35, "#3EA283", "#FFF7C7")
    citrus(s, 302, 195, 32)
    citrus(s, 337, 182, 19)
    s.save("oranges", 0.42)
    c.face("back", c.paper)
    soda_paper(c, True)
    caption(c, "wordmark", c.word, 23, 11, 124, 17, "#A53D1C", -3)
    caption(c, "owner", "@name", 22, 39, 170, 27, "#154742")
    c.text("role", "@title", 24, 72, 168, 9, c.ink, 700, 0.65)
    c.text("description", "@description", 24, 96, 174, 10, "#154742", 600)
    c.contact_line(24, 129, 174, 12, "#154742")
    c.art(detail or portrait, (226, 47, 84, 84), depth=0.15, circle=True)
    s = Sketch(c, 21)
    s.leaf(251, 173, 36, 13, -2.4, "#247463", "#E8FFC2")
    citrus(s, 262, 178, 23)
    s.line(curve((279, 178), (295, 190), (296, 150), (321, 164)), c.ink, 1.6)
    s.save("fruit", 0.27)


def gull(s, x, y, w, ink):
    for d in (-1, 1):
        s.brush(
            curve(
                (x, y),
                (x + d * w * 0.15, y - w * 0.39),
                (x + d * w * 0.72, y - w * 0.56),
                (x + d * w, y - w * 0.35),
            ),
            ink,
            w * 0.12,
        )


def sea(c, back):
    s = Sketch(c, 80 + back, c.paper)
    # Build transparent washes in broken horizontal strips, leaving paper highlights.
    for _ in range(16):
        x = 254 + s.rng.uniform(-55, 75)
        s.oval(
            x,
            83 + s.rng.uniform(-38, 36),
            s.rng.uniform(50, 101),
            "#65C5D623",
            ry=s.rng.uniform(26, 72),
            a=-0.22,
            jitter=3,
        )
    if not back:
        s.oval(248, 67, 50, "#F68B60", jitter=1.5)
        for _ in range(160):
            x, y = polar(248, 67, 51 * s.rng.random() ** 0.5, s.rng.random() * tau)
            s.oval(x, y, s.rng.uniform(1, 11), "#FFE27E25", ry=3)
        for x, y, w in [(128, 26, 10), (153, 36, 7), (306, 30, 16), (319, 41, 7)]:
            gull(s, x, y, w, c.ink)
        s.line([(22, 81), (86, 80), (120, 81)], "#DF7B57", 0.9)
    else:
        for x, y, w in [(130, 25, 10), (151, 18, 7), (162, 32, 5)]:
            gull(s, x, y, w, c.ink)
        for y in (86, 116, 147):
            s.line([(21, y), (178, y)], "#629DA7", 0.45)
        s.oval(263, 70, 53, c.paper)
        for i in range(46):
            s.dot(*polar(263, 70, 53, i * tau / 46), 2.8, c.paper)
        s.oval(263, 70, 48, "#F3B58A", c.ink, 0.7)
        s.oval(263, 70, 44, "#FCF8E5")
    # Distant headlands, cliffs and varying tide.
    for k, ink in enumerate(("#9BBABE80", "#508E9CAB", "#30778ED0")):
        s.fill(
            [
                (x, 156 + 3 * k - 21 * sin(x / 48 + k * 0.6 - 4) + s.rng.uniform(-1, 1))
                for x in range(185, 350, 2)
            ]
            + [(350, 161), (190, 161), (168, 160)],
            ink,
        )
    for j, ink in enumerate(("#469EBA90", "#60C8CB89", "#1787A6B0", "#106A90B0", "#0562859F")):
        pts = [
            (i, 158 + j * 12 + 3 * sin(i / 30 + j) + s.rng.uniform(-1, 1)) for i in range(-5, 350, 2)
        ]
        s.fill(pts + [(350, 227), (-5, 227)], ink)
        for _ in range(95):
            x = s.rng.uniform(0, 350)
            y = 158 + j * 12 + s.rng.uniform(-1, 16) + 4 * sin(x / 30 + j)
            s.oval(
                x,
                y,
                s.rng.uniform(0.9, 18),
                s.rng.choice(["#FFFFF474", "#F5FFFF49", "#2395AC56"]),
                ry=s.rng.uniform(0.25, 1.8),
                a=-0.04,
                jitter=0.5,
            )
    if back:
        s.fill(
            [(191, 175), (217, 161), (233, 165), (245, 157), (266, 172), (313, 177), (246, 180)], c.ink
        )
        s.fill([(220, 166), (225, 126), (234, 126), (240, 166)], c.paper, c.ink, 1)
        s.fill([(223, 141), (235, 141), (237, 151), (222, 151)], c.accent)
        s.fill([(220, 128), (229, 120), (239, 128)], c.accent, c.ink, 1)
        s.line([(229, 124), (229, 113)], c.ink, 1)
        s.line([(222, 135), (237, 135)], c.ink, 1)
        s.dot(229, 131, 2, c.ink)
    s.save("seascape", grain=7)


def tide_journal(c, whole, portrait, detail):
    c.face("front", c.paper)
    sea(c, False)
    c.text("wordmark", c.word, 18, 34, 112, 29, c.ink, 700, serif=True)
    c.text("character", c.character, 21, 86, 106, 10, "#9C3926", 600, 2.8, serif=True)
    c.text("owner", "@name", 20, 103, 107, 21, c.ink, 800, 2, serif=True)
    c.text("role", "@title", 22, 133, 106, 9, c.ink, 600, 1)
    c.art(whole, (138, 13, 201, 156), depth=c.spec["depth"], fit="contain", stroke=5)
    s = Sketch(c, 114)
    for x, y, r in [(139, 164, 1), (317, 175, 0.83)]:
        for j in range(3):
            s.brush(
                curve(
                    (x - 60 * r, y + 9 + j * 6),
                    (x - 18 * r, y + 29 + j * 4),
                    (x - 8 * r, y - 27 + j * 7),
                    (x + 51 * r, y - 11 + j * 5),
                ),
                [c.paper, "#448D9A", c.paper][j],
                3.6 - j * 0.6,
            )
        for _ in range(16):
            s.dot(x + s.rng.uniform(5, 42), y + s.rng.uniform(-23, 2), s.rng.uniform(0.4, 2.2), c.paper)
    # Foam at the waterline softens the bottom edge of a cropped bust.
    for j, ink in enumerate(["#64BFC8", "#3896AA", "#FFFDF3"]):
        wash = curve((149, 169 + j * 2), (195, 160 + j * 2), (236, 177 + j * 2), (337, 156 + j * 3))
        s.brush(wash, ink, 11 - j * 4)
    for _ in range(72):
        x = s.rng.uniform(159, 324)
        y = 168 - (x - 207) ** 2 / 1540 + s.rng.uniform(-5, 6)
        s.oval(x, y, s.rng.uniform(0.3, 4), c.paper, ry=s.rng.uniform(0.25, 1), a=-0.08)
    s.save("spray", 0.45)
    c.face("back", c.paper)
    sea(c, True)
    c.text("wordmark", c.word, 20, 14, 97, 16, c.ink, 600, serif=True)
    c.text("owner", "@name", 19, 39, 145, 22, c.ink, 700, 1, serif=True)
    c.text("role", "@title", 22, 70, 151, 9, c.ink, 500, 1)
    c.text("description", "@description", 21, 96, 158, 10, c.ink, 600, serif=True)
    c.contact_line(21, 126, 156, 11, c.ink)
    c.art(detail or portrait, (223, 30, 80, 80), depth=0.17, circle=True)
    s = Sketch(c, 115)
    s.line([(108, 194), (109, 154)], c.ink, 1)
    s.fill([(106, 159), (106, 186), (84, 187)], c.paper, c.ink, 0.55)
    s.fill([(112, 166), (113, 187), (125, 185)], c.accent, c.ink, 0.55)
    s.fill([(84, 190), (127, 189), (120, 196), (94, 197)], c.ink)
    s.line([(78, 196), (96, 198), (124, 197), (146, 195)], c.paper, 1.1)
    s.save("sailing", 0.29)


def skyline(c, back):
    s = Sketch(c, 122 + back, c.ink)
    for r in range(125, 60, -4):
        s.oval(253, 91, r, "#557ACA16", jitter=4)
    for _ in range(460):
        x = s.rng.randrange(343)
        y = s.rng.randrange(213)
        if x < 180 and 22 < y < 156:
            continue
        s.line([(x, y), (x + 6, y - 3)], "#739BDD33", s.rng.uniform(0.4, 1.8))
    s.oval(254, 86, 62 if back else 76, c.paper, "#FFCA6C", 1, jitter=1)
    for _ in range(35):
        x, y = polar(254, 86, s.rng.uniform(57, 70), tau * s.rng.random())
        s.oval(x, y, s.rng.uniform(1, 10), "#F4A45455")
    if back:
        s.oval(254, 86, 55, "#29365D", c.accent, 1.5)
    for _ in range(98):
        x, y = s.rng.randrange(341), s.rng.randrange(176)
        if (x < 181 and 16 < y < 157) or hypot(x - 254, y - 86) < 79:
            continue
        s.dot(x, y, s.rng.uniform(0.2, 1), s.rng.choice([c.paper, c.accent, "#B1CCF7"]))
    for x, y, r in [(130, 29, 7), (310, 21, 7), (330, 98, 4), (190, 15, 4), (56, 12, 3), (166, 44, 5)]:
        s.star(x, y, r, c.accent)
    for row, ink in enumerate(["#354471", "#243054", "#0E172F"]):
        x = -9
        while x < 345:
            w = s.rng.randint(14, 35)
            y = s.rng.randint(164, 177) + 17 * row
            if x > 191:
                y -= s.rng.randrange(20)
            peak = s.rng.randint(5, 14)
            s.fill([(x - 1, y), (x + w * 0.5, y - peak), (x + w, y), (x + w, 223), (x - 1, 223)], ink)
            s.line([(x + 3, y - 2), (x + 3, y - peak)], ink, 3)
            if row != 1:
                s.line([(x - 1, y), (x + w * 0.5, y - peak), (x + w, y)], "#869ADC", 0.68)
            for t in range(4, w - 2, 6):
                if s.rng.random() < 0.56:
                    s.line(
                        [(x + t, y + 5), (x + t, y + 9)],
                        s.rng.choice([c.paper, c.accent, "#7588AF"]),
                        2,
                    )
            x += w
    if not back:
        s.line(curve((21, 83), (50, 88), (80, 77), (114, 87)), c.accent, 1)
        s.star(117, 87, 5, c.paper)
    else:
        for y in (85, 115, 145):
            for x in range(20, 173, 5):
                s.line([(x, y), (x + 2, y)], "#9BABDF", 0.72)
    s.save("rooftops", grain=9)


def kitten(s, x, y):
    black = "#090F25"
    s.brush(curve((x - 1, y - 2), (x - 53, y + 4), (x - 7, y - 38), (x - 43, y - 30)), black, 5.5)
    s.oval(x, y - 14, 13, black, ry=18)
    s.fill(
        [
            (x - 13, y - 32),
            (x - 12, y - 48),
            (x - 3, y - 40),
            (x + 4, y - 40),
            (x + 13, y - 49),
            (x + 14, y - 31),
        ],
        black,
    )
    s.oval(x, y - 33, 14, black, ry=10)
    s.line([(x - 12, y - 43), (x - 13, y - 49), (x - 4, y - 41)], s.accent, 0.72)
    for d in (1, -1):
        s.oval(x + d * 6, y - 33, 2.9, s.paper, ry=1.65, a=-d * 0.28)
        s.line([(x + d * 6, y - 35), (x + d * 6, y - 31)], black, 0.84)
        for j in range(2):
            s.line([(x + d * 10, y - 29 + j), (x + d * 20, y - 32 + j * 4)], black, 0.77)
    s.line([(x - 8, y - 25), (x, y - 23), (x + 8, y - 25)], "#F46849", 2)
    s.dot(x + 1, y - 21, 2, s.paper)


def midnight_cat(c, whole, portrait, detail):
    c.face("front", c.ink)
    skyline(c, False)
    c.text("wordmark", c.word, 18, 17, 114, 48, c.paper, 800, serif=True)
    c.text("character", c.character, 22, 92, 107, 10, c.accent, 700, 2)
    c.text("owner", "@name", 21, 108, 105, 21, "#FFF1CE", 700, 3, serif=True)
    c.text("role", "@title", 22, 137, 110, 9, c.paper, 500, 1.5)
    c.art(portrait, (148, 15, 201, 203), depth=c.spec["depth"])
    s = Sketch(c, 124)
    kitten(s, 164, 199)
    s.fill([(63, 220), (139, 198), (174, 197), (220, 209), (261, 217)], "#090F25")
    s.line([(76, 216), (139, 198), (176, 197), (229, 212)], "#7787AF", 0.7)
    for x, y, r in [(149, 105, 9), (310, 98, 6), (318, 85, 3), (154, 84, 3)]:
        s.star(x, y, r, c.paper)
    s.save("nightwatch", 0.38, 7)
    c.face("back", c.ink)
    skyline(c, True)
    c.text("wordmark", c.word, 21, 14, 97, 16, c.accent, 800, serif=True)
    c.text("owner", "@name", 20, 38, 143, 22, c.paper, 700, 2, serif=True)
    c.text("role", "@title", 21, 69, 145, 9, "#FFEBBC", 600, 1)
    c.text("description", "@description", 21, 95, 157, 10, "#FFEBBC", 600, serif=True)
    c.contact_line(21, 126, 158, 10, c.paper)
    c.art(detail or portrait, (203, 35, 102, 102), circle=True, depth=0.13)
    s = Sketch(c, 126)
    kitten(s, 287, 197)
    s.star(213, 40, 8, c.paper)
    s.star(210, 58, 4, c.paper)
    s.save("kitten", 0.3)


def doodles(c, back):
    s = Sketch(c, 162 + back, c.paper)
    purple = "#9470F9"
    for x in range(4, 350, 13):
        s.line([(x, 0), (x - 4, 220)], "#AF9CF475", 0.65)
    for y in range(-5, 230, 13):
        s.line([(0, y), (340, y + 5)], "#98A3F667", 0.65)
    if not back:
        s.fill(
            [
                (0, 98),
                (68, 100),
                (26, 41),
                (84, 71),
                (78, 1),
                (120, 58),
                (202, 0),
                (161, 59),
                (200, 59),
                (158, 88),
                (193, 111),
                (149, 110),
                (198, 167),
                (135, 139),
                (148, 202),
                (101, 165),
                (48, 222),
                (56, 151),
                (-4, 190),
                (35, 140),
                (-5, 139),
            ],
            c.accent,
            c.ink,
            1.8,
            1.2,
        )
        for _ in range(27):
            x, y = polar(96, 104, s.rng.uniform(94, 124), s.rng.random() * tau)
            s.line([(x, y), (x * 0.75 + 24, y * 0.75 + 26)], c.ink, s.rng.uniform(0.55, 1.8), 0.39)
        for x, y in [(16, 31), (164, 179), (181, 89)]:
            s.star(x, y, 14, purple, 5, 0.47, -0.2, c.ink)
        for i in range(4):
            s.line(
                [(-5, 173 + i * 13), (104, 138 + i * 12), (37, 167 + i * 10), (132, 150 + i * 12)],
                purple,
                6,
                0.65,
            )
        for i in range(5):
            s.line([(205 + i * 2, 47 + i * 8), (324 + i * 2, 31 + i * 8)], c.accent, 13, 0.88)
        s.line([(213, 88), (308, 76), (255, 87), (318, 82)], c.ink, 1.9, 0.38)
        s.line([(225, 146), (299, 146)], purple, 6, 0.8)
        s.line([(228, 149), (301, 149)], purple, 2, 0.6)
        s.line([(308, 163), (322, 185), (267, 198), (272, 190), (250, 194), (267, 182)], c.ink, 2, 0.42)
    else:
        s.fill(
            [
                (0, 0),
                (122, 0),
                (109, 23),
                (140, 20),
                (106, 93),
                (143, 72),
                (114, 141),
                (136, 152),
                (111, 202),
                (134, 219),
                (-2, 220),
            ],
            purple,
            c.ink,
            2,
            0.88,
        )
        s.oval(78, 104, 66, c.accent, c.ink, 2, jitter=1)
        for i in range(4):
            s.line([(167, 84 + i * 30), (318, 84 + i * 30)], c.ink, 0.83)
        s.line([(169, 32), (226, 31), (178, 36), (231, 34)], c.accent, 4.6)
        for x in range(245, 322, 13):
            s.line([(x, 21), (x - 7, 28), (x, 35)], c.ink, 2)
        for i in range(7):
            s.line([(176 + i * 21, 189), (190 + i * 21, 189)], purple, 4.7)
    s.save("squared", grain=5)


def smile(s, x, y, r):
    s.oval(x, y, r, s.accent, s.ink, 2, jitter=0.49)
    for i in (-1, 1):
        s.line([(x + i * r * 0.32 - 1, y - r * 0.52), (x + i * r * 0.32 + 1, y - r * 0.14)], s.ink, 2)
    s.line(
        curve(
            (x - r * 0.66, y + r * 0.23),
            (x - r * 0.24, y + r * 0.91),
            (x + r * 0.52, y + r * 0.7),
            (x + r * 0.69, y - r * 0.15),
        ),
        s.ink,
        2,
    )


def skate_notes(c, whole, portrait, detail):
    c.face("front", c.paper)
    doodles(c, False)
    caption(c, "wordmark", c.word, 209, 32, 114, 34, c.ink, -8, 900)
    c.text("character", c.character, 221, 95, 85, 10, c.ink, 800, 2)
    caption(c, "owner", "@name", 219, 112, 93, 25, c.ink, -3)
    c.text("role", "@title", 222, 158, 90, 10, c.ink, 800, 1)
    c.art(whole, (5, 8, 190, 194), depth=c.spec["depth"], fit="contain", stroke=11)
    s = Sketch(c, 169)
    for i, ink in enumerate(["#8764E1", c.ink, c.accent]):
        s.brush(
            curve((-11, 202 + i * 2), (35, 201 + i * 2), (138, 205 + i * 2), (203, 193 + i * 3)),
            ink,
            11 - i * 4,
        )
    s.line([(131, 207), (178, 201), (192, 196)], c.ink, 1.4, 0.52)
    smile(s, 38, 177, 19)
    s.line([(138, 14), (139, 43), (130, 36), (141, 47), (150, 36)], "#8157D2", 3, 0.63)
    s.star(94, 185, 10, c.paper, edge=c.ink)
    s.save("sticker", 0.49)
    c.face("back", c.paper)
    doodles(c, True)
    caption(c, "wordmark", c.word, 165, 10, 78, 17, c.ink, -4, 900)
    caption(c, "owner", "@name", 167, 46, 142, 23, c.ink)
    c.text("role", "@title", 169, 93, 145, 10, c.ink, 800, 1)
    c.text("description", "@description", 169, 123, 146, 10, c.ink, 700)
    c.contact_line(169, 152, 146, 11, c.ink)
    c.art(detail or portrait, (18, 44, 120, 120), circle=True, depth=0.15, pitch=8)
    s = Sketch(c, 171)
    smile(s, 109, 169, 17)
    s.line([(17, 35), (26, 41), (11, 43), (21, 50)], c.ink, 3)
    s.save("smile", 0.3)


def camellia(s, x, y, r):
    # Cups made of overlapping curved petals. Veins radiate out from the pollen.
    for scale, n, colors in [
        (1, 7, ["#BB3040", "#CE4046", "#DB4D51"]),
        (0.73, 5, ["#EC5553", "#E03D46", "#D1373A"]),
        (0.45, 4, ["#F8665B", "#DF494A"]),
    ]:
        offset = s.rng.random() * tau
        for i in range(n):
            a = i * tau / n + offset
            length = r * scale * s.rng.uniform(0.89, 1.16)

            def p(u, v, a=a, length=length):
                return (x + length * (u * cos(a) - v * sin(a)), y + length * (u * sin(a) + v * cos(a)))

            edge = curve(p(0, 0), p(0.82, -0.94), p(1.06, -0.47), p(1, 0.06))
            edge += curve(p(1, 0.06), p(1.09, 0.56), p(0.43, 0.71), p(0, 0))
            s.fill(edge, s.rng.choice(colors), "#AC303A", 0.45)
            s.line(edge[13:38], "#FFAF8E", 0.76)
            for _ in range(7):
                v = s.rng.uniform(-0.36, 0.35)
                s.brush(
                    curve(p(0.19, 0), p(0.52, v * 0.76), p(0.76, v * 1.18), p(0.91, v)), "#F68B72", 0.48
                )
    s.oval(x, y, r * 0.21, "#B73232")
    for _ in range(20):
        u, v = polar(x, y, r * s.rng.uniform(0.09, 0.29), s.rng.random() * tau)
        s.line([(x, y), (u, v)], "#FCAE50", 0.58)
        s.dot(u, v, 0.82, "#FFE493")


def posy(s, x, y, r, angle):
    for i, a in enumerate([-0.77, 0.18, 0.95, 2.13, 3.06, 4.21]):
        s.leaf(
            x,
            y,
            r * s.rng.uniform(1.48, 2.44),
            0.74 * r,
            a + angle,
            ["#296354", "#4E8065", "#174E47"][i % 3],
            "#BDBB71",
        )
    camellia(s, x, y, r)


def letterhead(c, back):
    s = Sketch(c, 214 + back, c.paper)
    s.fill([(8, 8), (206, 8), (206, 332), (8, 332)], "#FFF7E6", "#A64B4E", 0.65)
    s.line([(11, 11), (203, 11), (203, 329), (11, 329), (11, 11)], "#C89657", 0.5)
    x = 107
    y, r = (69, 45) if back else (147, 81)
    s.oval(x, y, r + 2, "#FFE9CB", "#C29451", 0.84)
    s.oval(x, y, r - 2, "#F7CEAE", c.ink, 0.73)
    for j in range(94):
        u, v = polar(x, y, r + 5, tau * j / 94)
        s.dot(u, v, 0.72, "#B88144")
    for sign in (1, -1):
        a = pi * (1 - sign) / 2
        for j in range(7):
            u, v = polar(x, y, r + 7, a + 0.64 - j * 0.205)
            s.leaf(u, v, 16, 6, a - 0.7 - j * 0.15, "#6B9472", "#DDD098")
    if not back:
        posy(s, 29, 26, 19, 0.36)
        posy(s, 193, 314, 24, 1)
        posy(s, 185, 207, 14, 0.65)
        for sign in (1, -1):
            s.brush(
                curve(
                    (107 + sign * 30, 304),
                    (107 + sign * 43, 288),
                    (107 + sign * 52, 313),
                    (107 + sign * 24, 317),
                ),
                "#BA4B46",
                2,
            )
        s.star(107, 307, 5, "#B58A46")
    else:
        posy(s, 17, 319, 27, 1)
        posy(s, 200, 21, 24, 0.64)
        posy(s, 184, 310, 17, 0.34)
        for y in (190, 224, 259):
            s.line([(36, y), (179, y)], "#D8AF76", 0.65)
            for u in (32, 182):
                s.star(u, y, 2.7, "#B5834A")
    s.save("vellum", grain=6)


def camellia_letter(c, whole, portrait, detail):
    c.face("front", c.paper)
    letterhead(c, False)
    c.centered("wordmark", c.word, 17, 28, c.ink, 700, 1, True, 57)
    c.centered("character", c.character, 51, 9, c.ink, 600, 2.6, True, 73)
    c.centered("owner", "@name", 244, 21, c.ink, 800, 3.6, True, 58)
    c.centered("role", "@title", 277, 10, "#275145", 600, 2, True, 46)
    c.art(portrait, (32, 72, 150, 150), circle=True, depth=c.spec["depth"])
    s = Sketch(c, 231)
    posy(s, 43, 197, 20, -1.18)
    posy(s, 21, 185, 13, 1.32)
    posy(s, 178, 97, 17, 1.65)
    s.save("bouquet", 0.28)
    c.face("back", c.paper)
    letterhead(c, True)
    c.centered("wordmark", c.word, 123, 13, c.ink, 600, 1.2, True, 50)
    c.centered("owner", "@name", 144, 19, c.ink, 700, 3, True)
    c.centered("role", "@title", 173, 9, "#275145", 600, 2, True)
    c.centered("description", "@description", 202, 10, c.ink, 600, 1, True)
    c.contact_line(22, 236, c.w - 44, 11, "#275145", "center")
    c.art(detail or portrait, (66, 28, 82, 82), depth=0.14, circle=True, pitch=5)
    s = Sketch(c, 232)
    posy(s, 58, 88, 13, 0.32)
    posy(s, 153, 53, 10, 1.62)
    s.save("corsage", 0.24)


def bamboo(s, x, y, d, scale=1):
    ink = s.ink

    def p(a, b):
        return x + d * scale * a, y + scale * b

    for i in range(4):
        u, v = i * 15, i * 32
        s.brush(
            curve(p(u, v), p(u + 6, v + 9), p(u + 11, v + 24), p(u + 15, v + 31)), ink, (5 - i) * scale
        )
        s.line([p(u - 2, v + 1), p(u + 1, v), p(u + 4, v - 2)], ink, 1.2 * scale)
        if i == 0:
            continue
        for sign in (-1, 1):
            a, b = u + sign * 16, v + 18
            s.line([p(u, v), p(u + sign * 6, v + 10), p(a, b)], ink, scale)
            for j in range(5):
                tx, ty = p(a, b)
                angle = (0.06 + j * 0.44) if d * sign > 0 else (pi - 0.06 - j * 0.44)
                s.leaf(
                    tx,
                    ty,
                    s.rng.uniform(17, 39) * scale,
                    s.rng.uniform(2.5, 6) * scale,
                    angle,
                    s.rng.choice([ink, "#306253", "#456C5B"]),
                )


def mountains(c, back):
    s = Sketch(c, 253 + back, c.paper)
    if not back:
        s.oval(140, 104, 48, c.accent, jitter=0.45)
        for _ in range(170):
            x, y = polar(140, 104, s.rng.random() ** 0.5 * 49, s.rng.random() * tau)
            s.dot(x, y, s.rng.uniform(0.3, 1.2), "#FFD19F3D")
        for x, y, w in [(91, 47, 8), (99, 36, 4), (79, 58, 5)]:
            gull(s, x, y, w, c.ink)
    else:
        s.oval(107, 77, 52, "#B3442F")
        s.oval(107, 77, 49, c.paper, c.paper, 0.72)
        s.oval(107, 77, 46, "#E7D8B5", c.ink, 0.6)
        s.line([(39, 215), (175, 215)], "#8D764C", 0.6)
        s.oval(171, 305, 19, c.accent)
    for j in range(4):
        h = (326 if back else 192) + j * 13
        pts = []
        drift = 0
        for x in range(-3, 220):
            drift = 0.9 * drift + s.rng.uniform(-1.64, 1.64)
            y = h + (
                11 * sin(x / 19 + j)
                + 6 * sin(x / 6 + j)
                + drift
                - (34 if back else 62) * (abs(x - 107) / 107) ** 1.7
            )
            pts.append((x, y))
        for i in range(8):
            path = [(x, y + i * 3 + s.rng.uniform(-1.3, 1.6)) for x, y in pts]
            s.fill(
                path + [(222, h + 25 + i * 1.4), (-3, h + 25 + i * 1.4)],
                ["#50766B0F", "#50786B18", "#15453920", "#133C352B"][j],
            )
        for x, y in pts[::2]:
            s.brush(
                curve((x, y), (x + 1, y + 8), (x - 5, y + 9), (x - 4, y + 22)),
                "#19463720",
                s.rng.uniform(0.2, 3),
            )
        for _ in range(80):
            s.oval(
                s.rng.uniform(0, 214),
                h + s.rng.uniform(7, 50),
                s.rng.uniform(12, 87),
                "#FAF6E715",
                ry=s.rng.uniform(0.5, 4),
            )
    if not back:
        for y in (262, 263, 268):
            s.brush(curve((43, y), (80, y - 3), (142, y + 2), (188, y - 1)), "#41645085", 0.95)
        bamboo(s, 217, -46, -1, 0.85)
    else:
        bamboo(s, 221, -45, -1, 0.82)
        gull(s, 133, 292, 8, c.ink)
        gull(s, 153, 284, 5, c.ink)
    s.save("mountains", grain=6)


def bamboo_path(c, whole, portrait, detail):
    c.face("front", c.paper)
    mountains(c, False)
    if len(c.word) <= 3 and all("\u3400" <= ch <= "\u9fff" for ch in c.word):
        c.text("wordmark", c.word, 24, 33, 100, 28, c.ink, 800, serif=True)
        c.elements[-1].update(w=32, h=99)
        c.elements[-1]["style"].update(writingMode="vertical", columnLength=3)
    else:
        c.text("wordmark", c.word, 15, 36, 64, 19, c.ink, 800, serif=True)
    c.rect("seal", (20, 12, 12, 16), c.accent, -5)
    c.rect("sealInset", (23, 15, 6, 10), c.paper, -5)
    c.rect("sealMark", (24, 16, 4, 8), c.accent, -5)
    c.text("character", c.character, 22, 136, 57, 9, c.ink, 700, 0.8, serif=True)
    c.centered("owner", "@name", 276, 21, c.ink, 700, 4, True, 63)
    c.centered("role", "@title", 309, 10, c.ink, 600, 2, True, 44)
    c.art(whole, (83, 38, 116, 227), depth=c.spec["depth"], fit="contain")
    s = Sketch(c, 283)
    # A bank of mist across the foothills also anchors short portraits.
    for _ in range(36):
        y = 208 + s.rng.gauss(0, 7)
        x = s.rng.gauss(140, 19)
        s.brush(
            curve((x - 82, y), (x - 48, y + 3), (x + 48, y - 8), (x + 78, y - 5)),
            "#F6F1DC82",
            s.rng.uniform(0.6, 4.8),
        )
    bamboo(s, -39, 146, 1, 0.94)
    s.leaf(178, 263, 21, 3, -0.56, "#427562")
    s.leaf(177, 262, 19, 3, -0.15, "#427562")
    s.save("bamboo", 0.35)
    c.face("back", c.paper)
    mountains(c, True)
    c.centered("wordmark", c.word, 139, 11, "#9F3F2E", 700, 2, True, 35)
    c.centered("owner", "@name", 161, 20, c.ink, 800, 3, True, 35)
    c.centered("role", "@title", 195, 9, c.ink, 600, 2, True, 35)
    c.centered("description", "@description", 227, 10, c.ink, 600, 1, True)
    c.contact_line(23, 253, c.w - 46, 11, c.ink, "center")
    c.art(detail or portrait, (64, 34, 86, 86), circle=True, depth=0.13)
    s = Sketch(c, 281)
    bamboo(s, -27, -14, 1, 0.9)
    s.save("twig", 0.28)


LAYOUTS = {
    fn.__name__: fn
    for fn in (
        orange_soda,
        tide_journal,
        midnight_cat,
        skate_notes,
        camellia_letter,
        bamboo_path,
    )
}
