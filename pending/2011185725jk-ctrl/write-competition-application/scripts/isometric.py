"""Parametric exploded diagrams for conceptual explanations, never sample photographs."""
from __future__ import annotations

from textwrap import wrap

import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageColor

S = 3


def tint(color, amount):
    rgb = ImageColor.getrgb(color) if isinstance(color, str) else color
    return tuple(round(v + (255-v)*amount if amount > 0 else v*(1+amount)) for v in rgb)


class Scene:
    def __init__(self, height):
        self.image = Image.new("RGB", (S*800, S*height), "white")
        self.draw = ImageDraw.Draw(self.image)
        self.y = 0

    def point(self, x, y, z):
        return (round(S*(175 + x-y)), round(S*(self.y + .41*(x+y)-z)))

    def polygon(self, points, color):
        self.draw.polygon([self.point(*pt) for pt in points], fill=color)

    def line(self, points, color, width=1):
        self.draw.line([self.point(*pt) for pt in points], fill=color, width=max(1, round(width*S)))

    def box(self, x, y, w, d, z, h, color, edge=True):
        a, b, c, e = (x,y,z+h), (x+w,y,z+h), (x+w,y+d,z+h), (x,y+d,z+h)
        self.polygon([b,c,(x+w,y+d,z),(x+w,y,z)], tint(color,-.38))
        self.polygon([e,c,(x+w,y+d,z),(x,y+d,z)], tint(color,-.18))
        self.polygon([a,b,c,e], color)
        if w >= 50 and d >= 35:
            # Directional highlight along the surface, independent of zoom.
            for k in range(80):
                u = x+w*k/80
                v = x+w*(k+1)/80
                gloss = .23*(1-k/80)**2 - .045*k/80
                self.polygon([(u,y,z+h),(v,y,z+h),(v,y+d,z+h),(u,y+d,z+h)],tint(color,gloss))
        if edge:
            self.line([e,c,b],tint(color,.62),.65)

    def shadow(self, x, y, w, d, z, blur=4, alpha=90):
        mask = Image.new("L", self.image.size)
        points = [self.point(u,v,z) for u,v in [(x,y),(x+w,y),(x+w,y+d),(x,y+d)]]
        ImageDraw.Draw(mask).polygon(points, fill=alpha)
        self.image.paste("#0B2741", mask=mask.filter(ImageFilter.GaussianBlur(blur*S)))

    def disk(self, x, y, z, r, color):
        a,b = self.point(x,y,z)
        self.draw.ellipse((a-S*r,b-.41*S*r,a+S*r,b+.41*S*r),fill=color)

    def base(self, color):
        self.shadow(-79,-60,176,132,-16,8,56)
        self.box(-86,-65,172,130,-13,8,"#839BAE")
        self.box(-86,-65,172,130,-8,7,color)
        self.box(-86,-65,172,130,-2,2,tint(color,.28))
        self.line([(-85,-64,.5),(85,-64,.5),(85,64,.5),(-85,64,.5),(-85,-64,.5)],"white",.7)
        self.line([(-85,65,-5),(85,65,-5)],tint(color,.35),.6)
        for x in (-76,76):
            for y in (-55,55):
                self.disk(x,y,1,4,"#FAFFFF")
                self.disk(x,y,1,2.9,"#50768B")
                self.line([(x-1,y,1),(x+1,y,1)],"white",.65)

    def chip(self, accent):
        for i in range(-4,5):
            for sign in (-1,1):
                for swap in (True,False):
                    pts = [(23*sign,i*5,1),(36*sign,i*5,1),(44*sign,i*8,1),
                           ((47+((i+4)%3)*4)*sign,i*8,1)]
                    if swap:
                        pts = [(y,x,z) for x,y,z in pts]
                    self.line(pts,"#37989D",1.2)
                    self.disk(*pts[-1],2.1,"#235770")
        self.shadow(-25,-25,60,60,0)
        self.box(-31,-31,62,62,1,5,"#103349")
        for i in range(-25,26,5):
            self.box(i,29,2.3,6,1,3,"#EDB55B")
            self.box(29,i,6,2.3,1,3,"#EDB55B")
        self.box(-26,-26,52,52,6,10,"#21465B")
        self.box(-20,-20,40,40,16,2,accent)
        self.box(-12,-12,24,24,18,1,tint(accent,.45))
        for i in (-64,52):
            for j in (-42,36):
                self.box(i,j,13,7,0,5,"#426274")

    def optics(self, accent):
        for y in (-44,36):
            self.shadow(-55,y,122,10,0)
            self.box(-59,y,118,8,1,6,"#30566F")
            for x in range(-55,55,10):
                self.box(x,y+1,7,6,7,1,"#FFF2B2")
        self.shadow(-25,-19,60,49,0,6)
        self.box(-32,-24,64,48,0,14,"#264D67")
        self.box(-31,-23,62,46,14,3,"#DCEAF2")
        for i in range(13):
            self.disk(0,0,17+i,29,["#102A42","#36566C","#163549"][i%3])
        for r,c in [(29,"#89B1C2"),(26,"#132F46"),(21,accent),(18,"#091C36"),
                    (15,"#124066"),(11,"#071F36")]:
            self.disk(0,0,30,r,c)
        self.disk(-4,-3,31,5,"#A5F4FF")
        self.disk(6,0,30,2,"white")

    def conveyor(self, accent):
        self.shadow(-64,-36,147,78,0)
        self.box(-73,-39,146,78,1,9,"#254660")
        for x in range(-70,71,8):
            self.box(x,-36,6,72,10,2,"#89A5BA",False)
            self.line([(x+2,-36,12),(x+2,36,12)],"#E5F3FF",1.7)
        for x,y in [(-48,-17),(6,-15)]:
            self.box(x,y,37,33,12,24,"#E7B471")
            self.box(x+15,y,7,33,36,.6,"#F8DDAB")
            self.box(x+3,y+5,11,17,36,.8,"#FFFFFF")
            for j in (5,7,8,11,12):
                self.line([(x+j,y+7,37),(x+j,y+20,37)],"#1C354C",.55)
        self.box(-73,36,146,5,7,8,accent)

    def modules(self, accent):
        for x in (-55,1):
            for y in (-41,1):
                self.shadow(x+3,y+3,52,38,0)
                self.box(x,y,52,38,0,12,accent if x == y+14 else "#E7F4FA")

    def lattice(self, accent):
        for j in range(5):
            for i in range(7):
                x,y = (i-3)*20,(j-2)*20
                if i < 6:
                    self.line([(x,y,8),(x+20,y,8)],accent,2)
                if j < 4:
                    self.line([(x,y,8),(x,y+20,8)],accent,2)
        for j in range(5):
            for i in range(7):
                x,y = self.point((i-3)*20,(j-2)*20,8)
                for r in range(18,0,-1):
                    dx = (18-r)/3
                    self.draw.ellipse((x-r-dx,y-r-dx,x+r-dx,y+r-dx),
                                      fill=tint(accent,.9-1.22*(r/18)**.5))

    def grid(self, accent):
        for i in range(-60,61,20):
            self.line([(i,-45,1),(i,45,1)],accent,.6)
        for i in range(-45,46,15):
            self.line([(-60,i,1),(60,i,1)],accent,.6)


def render_isometric(spec, palette, out):
    layers = spec["layers"]
    if not 2 <= len(layers) <= 5:
        raise ValueError("isometric_layers 每图需要 2–5 层")
    top = 105 if spec.get("title") else 80
    step = 132
    height = top + (len(layers)-1)*step + 96
    scene = Scene(height)
    for x in (44, 306):
        for y in range(top, height-100, 7):
            scene.draw.line([(x*S,y*S),(x*S,(y+3)*S)],fill="#88A5BA",width=2)
    motifs = {"lattice":scene.lattice, "chip":scene.chip, "optics":scene.optics, "conveyor":scene.conveyor,
              "grid":scene.grid, "modules":scene.modules, "plain":lambda c: None}
    for i in reversed(range(len(layers))):
        layer = layers[i]
        scene.y = top+i*step
        motif = layer.get("motif","plain")
        if motif not in motifs:
            raise ValueError(f"未知示意类型 {motif}")
        scene.base(layer.get("color", ["#A9DAE9","#6ACAC5","#BDD1E4"][i%3]))
        motifs[motif](layer.get("accent","#078887"))
    fig = plt.figure(figsize=(8,height/100),dpi=300)
    ax = fig.add_axes([0,0,1,1], xlim=(0,800), ylim=(height,0))
    ax.axis("off")
    ax.imshow(np.asarray(scene.image), extent=(0,800,height,0))
    try:
        def label(x, y, text, size, color, bold=False):
            result = ax.text(x,y,text,fontsize=size,color=color,weight="bold" if bold else "normal",
                             va="center",linespacing=1.55)
            box = result.get_window_extent(fig.canvas.get_renderer())
            if box.x1 > fig.bbox.x1 - 6 or box.height > 195:
                raise ValueError(f"图注过长，请精简或拆图：{text}")
        if spec.get("title"):
            label(16,19,spec["title"],13,palette["ink"],True)
        for i,layer in enumerate(layers):
            y = top+i*step
            accent = layer.get("accent",palette["secondary"])
            ax.plot([320,363,380],[y+6,y+6,y-11],color="#92ADBD",lw=.9)
            ax.scatter([320],[y+6],s=22,c=accent,edgecolors="white",linewidths=.7)
            label(393,y-14,f"{i+1:02d}",11,accent,True)
            label(438,y-15,layer["name"],14,palette["ink"],True)
            lines = wrap(layer.get("desc",""),width=22)
            if len(lines)>2:
                raise ValueError("每层说明请精简至两行")
            label(394,y+29,"\n".join(lines),10.8,"#39536B")
        fig.savefig(out,dpi=300)
    finally:
        plt.close(fig)
