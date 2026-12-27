"""Orthographic exploded views for technical illustrations, in model units, not to scale.

Each solid is ray-intersected locally. A second view from the key light supplies
cast shadows. These motifs describe components; they never infer measurements.
"""
from __future__ import annotations

from math import ceil
from pathlib import Path
import re

import matplotlib as mpl
from matplotlib import font_manager
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont


def unit(v):
    a = np.asarray(v, dtype=np.float32)
    return a / np.linalg.norm(a)


EYE = unit([.55, -.88, .46])
LIGHT = unit([-.52, -.46, .85])


class View:
    """Crop the ray grid to each primitive's projected bounds. Higher depth wins."""

    def __init__(self, eye, scale, width, height, normals=True):
        self.scale = scale
        right = unit([-eye[1], eye[0], 0])
        self.basis = np.stack([right, np.cross(right, eye), eye])
        self.offset = np.array([width / 2, height / 2], dtype=np.float32)
        self.depth = np.full((height, width), -1000, dtype=np.float32)
        self.normal = np.zeros((height, width, 3), np.float32) if normals else None
        self.index = np.zeros((height, width), np.int32) if normals else None

    def draw(self, index, center, half, axis, bevel):
        r, d, e = self.basis
        x, y, t = self.basis @ np.array(center, np.float32)
        a, b = abs(self.basis[:2]) @ np.array(half, np.float32)
        s = self.scale
        cx, cy = self.offset
        h, w = self.depth.shape
        i, j = max(0, int(cx+s*(x-a))), max(0, int(cy+s*(y-b)))
        u = (np.arange(i, min(w, ceil(cx+s*(x+a))), dtype=np.float32) - cx)/s - x
        v = (np.arange(j, min(h, ceil(cy+s*(y+b))), dtype=np.float32)[:, None] - cy)/s - y
        area = np.s_[j:j+len(v), i:i+len(u)]
        p = [u*r[k]+v*d[k] for k in range(3)]
        if axis is None:
            far = [(np.copysign(m, e[k])-p[k])/e[k] for k, m in enumerate(half)]
            near = [q - 2*m/abs(e[k]) for k, (q, m) in enumerate(zip(far, half))]
            z = np.minimum.reduce(far)
            mask = z >= np.maximum.reduce(near)
        else:
            # Cylinder caps and quadratic side intersection, aligned to a model axis.
            k, l = (axis+1) % 3, (axis+2) % 3
            aa = e[k]**2 + e[l]**2
            bb = p[k]*e[k] + p[l]*e[l]
            disc = bb**2 - aa*(p[k]**2+p[l]**2-half[k]**2)
            root = np.sqrt(np.maximum(0, disc))
            cap = (np.copysign(half[axis], e[axis])-p[axis])/e[axis]
            z = np.minimum(cap, (-bb+root)/aa)
            mask = (disc >= 0) & (z >= np.maximum(cap-2*half[axis]/abs(e[axis]), (-bb-root)/aa))
        depth = self.depth[area]
        mask &= z+t > depth
        if self.normal is not None:
            coords = [p[k][mask]+e[k]*z[mask] for k in range(3)]
            # Smooth the normal over a narrow bevel, leaving the broad faces planar.
            if axis is None:
                n = [np.sign(q)*np.maximum(0, abs(q)-m+bevel) for q, m in zip(coords, half)]
            else:
                n = coords.copy()
                side = np.maximum(0, np.hypot(coords[k], coords[l])-half[k]+bevel) / half[k]
                n[k], n[l] = coords[k]*side, coords[l]*side
                q = coords[axis]
                n[axis] = np.sign(q)*np.maximum(0, abs(q)-half[axis]+bevel)
            n = np.stack(n, axis=1)
            self.normal[area][mask] = n / np.maximum(np.sqrt((n*n).sum(axis=1, keepdims=True)), 1e-6)
            self.index[area][mask] = index
        depth[mask] = z[mask]+t


def blur(field, radius):
    mask = Image.fromarray(np.uint8(np.clip(field*255, 0, 255)))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def shade(camera, light, materials):
    """Evaluate the same area light, environment and contact shading for all layers."""
    r, down, eye = camera.basis
    z = camera.depth
    y, x = np.nonzero(z > -999)
    depth, n = z[y,x], camera.normal[y,x]
    uv = (np.float32(np.stack([x,y], axis=1)) - camera.offset) / camera.scale
    world = uv @ camera.basis[:2] + depth[:,None]*eye
    lx, ly, lz = (world @ light.basis.T).T
    ix = np.rint(lx*light.scale + light.offset[0]).astype(int)
    iy = np.rint(ly*light.scale + light.offset[1]).astype(int)
    cast = np.zeros_like(z)
    cast[y,x] = light.depth[iy,ix] > lz + .65
    cast = .48*blur(cast, 2) + .52*blur(cast, 8)
    # Nearby surfaces above the tangent plane occlude ambient illumination.
    nu, nv, ne = (n @ camera.basis.T).T
    ao = np.zeros_like(depth)
    for radius in (2, 8):
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(-1,-1),(1,-1)):
            step = int(radius*camera.scale)
            dz = z[y+dy*step, x+dx*step] - depth
            distance = (radius**2*(dx*dx+dy*dy)+dz*dz)**.5
            dot = (radius*(nu*dx+nv*dy)+ne*dz)/distance
            ao += np.maximum(dot-.06, 0) * np.exp(-distance/18)
    occlusion = np.zeros_like(z)
    occlusion[y,x] = np.minimum(.54, ao*.17)
    ambient = 1-blur(occlusion, 4)[y,x]
    mat = np.asarray(materials, np.float32)[camera.index[y,x]]
    base, metallic, gloss = mat[:,:3], mat[:,3], mat[:,4]
    key = np.maximum(n @ LIGHT, 0) * (1-cast[y,x])
    direct = .47 + .14*n[:,2] + .41*key
    reflected = 2*ne[:,None]*n-eye
    # Soft studio strips reflected in metal. Falloff is in world coordinates.
    sx = reflected[:,0] + .003*world[:,0]
    sz = reflected[:,2] - .004*world[:,1]
    bands = .68*np.exp(-((sx+.42)/.17)**2) + .47*np.exp(-((sz-.44)/.12)**2)
    half = unit(eye+LIGHT)
    highlight = np.maximum(n @ half, 0)**45 * (1-cast[y,x])
    grain = np.random.default_rng(4).standard_normal(len(y), dtype=np.float32)
    gain = (direct - .00086*world[:,0] + .001*world[:,1]) * ambient
    gain += metallic*(.035*np.sin(world[:,1]*.15)+grain*.009)
    lightness = (bands*metallic*.24 + gloss*(highlight*.55+.38*(1-ne)**3)) * ambient
    rgb = base*gain[:,None] + (lightness*232)[:,None]
    # Coated optical glass: internal reflections and a softly reflected key light.
    glass = gloss > 1
    if glass.any():
        u, v = (world[glass,:2] @ camera.basis[:2,:2].T).T
        u, v = u/19, v/(19*eye[2])
        radius = np.hypot(u, v)
        rim = np.exp(-((radius-.79)/.12)**2)
        color = np.array([8,18,35]) + rim[:,None]*np.array([1,47,67])
        color += np.exp(-((radius-.54)/.029)**2)[:,None]*np.array([8,33,50])
        color += np.exp(-((u+.26)**2+(v+.29)**2)/.14)[:,None]*np.array([25,63,85])
        for a,b,rx,ry in [(-.34,-.35,.13,.16),(.28,.39,.055,.11),(-.15,-.22,.045,.06)]:
            reflection = np.exp(-(((u-a)/rx)**2+((v-b)/ry)**2)**2)
            color += reflection[:,None] * np.array([170,200,209])
        rgb[glass] = color
    image = np.full((*z.shape, 3),255,np.uint8)
    image[y,x] = np.uint8(np.clip(rgb, 0, 255))
    return Image.fromarray(image), z > -999


STEEL = "#C0D0DE"
EDGE = "#7F9CB4"
WHITE = "#D5E2EC"
NAVY = "#213A50"
INK = "#132637"
TEAL = "#128A92"
GOLD = "#EABB71"


class Assembly:
    def __init__(self, layer):
        self.objects = []
        self.accent = layer.get("accent", TEAL)
        self.face = layer.get("color", WHITE)

    def solid(self, center, size, color, metal=.1, gloss=.6, axis=None, bevel=.8):
        half = tuple(v/2 for v in size)
        self.objects.append((center, half, axis, min(bevel, min(half)*.85),
                             (*ImageColor.getrgb(color)[:3], metal, gloss)))

    def box(self, x,y,z, w,d,h, color, metal=.1):
        self.solid((x,y,z+h/2),(w,d,h),color,metal)

    def ring(self, x,y,z, radius,h, color, metal=.84):
        self.solid((x,y,z+h/2),(2*radius,2*radius,h),color,metal,1,2)

    def bolt(self, x,y,z):
        self.ring(x,y,z,3.4,.45,INK)
        self.ring(x,y,z+.45,2.65,.8,STEEL)
        self.ring(x,y,z+1.25,1.1,.1,NAVY)

    def base(self):
        self.box(0,0,-11,198,99,5,EDGE,.65)
        self.box(0,0,-6,197,98,1.5,INK,.75)
        self.box(0,0,-4.5,200,100,4.5,self.face,.41)
        for x in (-91,91):
            for y in (-42,42):
                self.bolt(x,y,0)
        for x in (-75,75):
            self.box(x,-50,-3.6,19,.5,2.1,self.accent)

    def optics(self):
        for x in (-66,66):
            self.box(x,0,0,20,81,6,NAVY,.63)
            self.box(x,0,6,17,77,3,EDGE,.82)
            self.box(x,0,9,14,73,1,INK,.5)
            for y in range(-30,31,10):
                self.box(x,y,10,11,8,1.2,GOLD,.65)
                self.box(x,y,11.2,9,6,.7,"#FFF3C6")
        self.box(0,0,0,80,68,4,NAVY,.4)
        self.box(0,0,4,75,62,13,"#344E63",.64)
        for x in range(-28,30,5):
            self.box(x,-31.1,7,2,.35,7,INK)
        self.box(0,0,17,77,63,2,STEEL,.55)
        for x in (-32,32):
            for y in (-25,25):
                self.bolt(x,y,19)
        self.ring(0,0,19,29,4,INK)
        self.ring(0,0,23,27,3,self.accent)
        for i in range(4):
            self.ring(0,0,26+i*2.5,26,1.4,NAVY)
            self.ring(0,0,27.4+i*2.5,25,1.1,INK)
        self.ring(0,0,36,26,1.6,EDGE)
        self.ring(0,0,37.6,25,1,INK)
        self.ring(0,0,38.6,21,.5,self.accent)
        self.ring(0,0,39.1,20,.5,INK)
        self.solid((0,0,39.61),(38,38,.2),INK,0,2,2)

    def chip(self):
        self.box(0,0,0,172,85,3,"#125968",.4)
        self.box(0,0,3,64,64,4,INK,.55)
        for i in range(-26,27,4):
            for sign in (-1,1):
                self.box(sign*34,i,3,6,1.8,2,GOLD,.78)
                self.box(i,sign*34,3,1.8,6,2,GOLD,.78)
                self.box(sign*46,i,3,19,.65,.2,"#79BEC2",.7)
                self.ring(sign*56,i,3,.93,.36,GOLD)
        self.box(0,0,7,57,57,6,"#284259",.63)
        self.box(0,0,13,50,50,1.7,EDGE,.91)
        self.box(0,0,14.7,45,45,2.1,STEEL,.95)
        self.box(0,0,16.8,29,29,1.6,self.accent,.87)
        for x in (-70,70):
            for y in (-24,0,24):
                self.box(x,y,3,15,16,5,INK,.6)
                self.box(x,y,8,10,12,.4,NAVY,.8)
                for dx in (-10,10):
                    for dy in (-5,0,5):
                        self.box(x+dx,y+dy,3,5,2,1.7,STEEL,.8)
            for y in (-35,35):
                self.bolt(x,y,3)
        for x in range(-49,50,5):
            self.box(x,-40,3,3.3,4,.25,GOLD,.76)

    def conveyor(self):
        self.box(0,0,0,178,69,7,NAVY,.62)
        for x in range(-84,85,8):
            self.solid((x,0,9),(7.6,70,7.6),STEEL,.98,1,1)
        for y in (-36,36):
            self.box(0,y,1,180,5,13,NAVY,.64)
            self.box(0,y,14,181,5,1.6,self.accent,.54)
            self.box(0,y*1.07,6,175,.85,2,EDGE,.86)
        for x,y in [(-43,1),(26,-1)]:
            self.box(x,y,12.8,47,42,28,"#E2AF71",.03)
            self.box(x,y,40.8,9,42.1,.2,"#F4D09B")
            self.box(x,y-21.04,33,9,.14,8,"#F4D09B")
            self.box(x,y,41,.5,42,.14,"#BF9058")
            self.box(x-12,y-2,40.8,13,23,.25,WHITE)
            for i,w in [(0,1),(2,.5),(3.5,1.4),(5.5,.5),(7.5,1.6),(9.5,.6)]:
                self.box(x-17+i,y,41.1,w,15,.14,INK)

    def assembly(self):
        for x in (-42,42):
            for y in (-20,20):
                self.box(x,y,0,78,35,5,NAVY,.37)
                self.box(x,y,5,77,34,9,self.accent if (x<0 and y>0) else STEEL,.65)
                for dx in (-32,32):
                    self.bolt(x+dx,y,14)

    def render(self):
        camera = View(EYE, 5, 1280, 720)
        light = View(LIGHT, 3, 810, 810, normals=False)
        for i, (center, half, axis, bevel, _) in enumerate(self.objects):
            camera.draw(i, center, half, axis, bevel)
            light.draw(i, center, half, axis, bevel)
        return shade(camera, light, [o[-1] for o in self.objects])


def fonts(spec):
    available = {f.name for f in font_manager.fontManager.ttflist}
    preferred = [spec.get("font"), *mpl.rcParams["font.sans-serif"][:1], "Microsoft YaHei",
                 "Noto Sans CJK SC", "Noto Sans SC", "PingFang SC", "SimHei", "SimSun"]
    family = next((name for name in preferred if name in available and name != "DejaVu Sans"), "DejaVu Sans")

    def load(size, weight="normal"):
        props = font_manager.FontProperties(family=family, weight=weight)
        return ImageFont.truetype(font_manager.findfont(props), size)

    return load(43), load(58, "bold"), load(45, "bold"), load(64, "bold")


def wrap_label(text, font, width):
    """Measure mixed-script copy in pixels instead of counting CJK and Latin alike."""
    lines, current = [], ""
    for token in re.findall(r"(?:[\u3000-\u9fff]|[^\s\u3000-\u9fff]+)[。！：，、；）？]*|\s+", text.strip()):
        if font.getlength(current+token) > width:
            lines.append(current.rstrip())
            current = ""
        current += token if current else token.lstrip()
    if current:
        lines.append(current.rstrip())
    if len(lines) > 3 or any(font.getlength(line) > width for line in lines):
        raise ValueError("Layer description too long for three lines; shorten it or split the figure.")
    return lines


def render_depth(spec: dict, palette: dict, out: Path) -> None:
    """Render two to five related components, aligned in a single orthographic view."""
    layers = spec["layers"]
    if not 2 <= len(layers) <= 5:
        raise ValueError("depth_layers requires 2–5 layers")
    title = spec.get("title", "")
    bfont, hfont, number, heading = fonts(spec)
    ink = palette.get("ink", "#193246")
    accent = palette.get("secondary", "#136D7B")
    first = (334 if layers[0].get("motif") == "conveyor" else 266) + (118 if title else 0)
    step = 486
    last = first + step*(len(layers)-1)
    canvas = Image.new("RGB", (2400, last+337), "white")
    draw = ImageDraw.Draw(canvas)
    if title:
        if heading.getlength(title)>2290:
            raise ValueError("Shorten diagram title")
        draw.text((48,65), title, fill=ink, font=heading, anchor="lm")
    for x in (144, 1136):
        for y in range(first, last, 26):
            draw.line((x,y,x,y+12),fill="#9FB1BF",width=3)
    # Projection of the mounting plate on each exploded plane. Stack a diffuse
    # ambient halo beneath a narrower shadow cast toward the right.
    shadow = Image.new("L", (1280,720))
    ImageDraw.Draw(shadow).polygon([(100,395),(360,222),(1190,443),(930,616)], fill=255)
    soft = shadow.filter(ImageFilter.GaussianBlur(34)).point(lambda a:a*.13)
    hard = shadow.filter(ImageFilter.GaussianBlur(12)).point(lambda a:a*.17)
    motifs = {"optics":"optics", "chip":"chip", "conveyor":"conveyor", "assembly":"assembly",
              "modules":"assembly", "plain":None}
    for i in reversed(range(len(layers))):
        layer = layers[i]
        motif = layer.get("motif", "plain")
        name = layer.get("name", "").strip()
        if motif not in motifs:
            raise ValueError(f"Unsupported depth motif: {motif}")
        if not name or hfont.getlength(name)>855:
            raise ValueError("Supply a short name for each layer")
        desc = wrap_label(layer.get("desc", ""), bfont, 990)
        scene = Assembly(layer)
        scene.base()
        if motifs[motif]:
            getattr(scene, motifs[motif])()
        image, mask = scene.render()
        y = first + i*step
        canvas.paste("#102D48", (23,y-343), soft)
        canvas.paste("#102D48", (9,y-350), hard)
        canvas.paste(image, (0,y-360), Image.fromarray(mask))

        # Leaders finish clear of the type, with a white keyline over dark surfaces.
        px, py = (934, y-8) if motif == "optics" else (992, y+7)
        lead = [(px,py), (1194,py), (1256,y-55), (1334,y-55)]
        draw.line(lead, fill="white", width=9)
        draw.line(lead, fill="#688798", width=4)
        draw.ellipse((px-15, py-15, px+15, py+15), fill="white")
        draw.ellipse((px-10, py-10, px+10, py+10), fill=accent)
        draw.text((1370,y-57), f"{i+1:02}", fill=accent, font=number, anchor="lm")
        draw.text((1482,y-57), name, fill=ink, font=hfont, anchor="lm")
        for k,line in enumerate(desc):
            draw.text((1370,y+46+66*k), line, fill="#405768", font=bfont, anchor="lm")
    canvas.save(out, format="PNG", dpi=(300,300))
