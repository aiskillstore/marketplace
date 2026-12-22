"""Text-free, independent ornaments for the print layouts. Coordinates are logical units."""
from math import cos, pi, sin, tau
from random import Random

from PIL import Image, ImageDraw


class Plate:
    scale = 6

    def __init__(self, w, h):
        self.image = Image.new('RGBA', (round(w*self.scale), round(h*self.scale)))
        self.draw = ImageDraw.Draw(self.image)

    def stroke(self, points, ink, weight=.35):
        self.draw.line([(round(x*self.scale), round(y*self.scale)) for x,y in points],
                       fill=ink, width=max(1, round(weight*self.scale)), joint='curve')

    def disk(self, x, y, r, ink):
        self.draw.ellipse(tuple(round(p*self.scale) for p in (x-r, y-r, x+r, y+r)), fill=ink)

    def ellipse(self, x, y, rx, ry, ink, weight=.38, angle=0):
        def point(t):
            a, b = rx*cos(t), ry*sin(t)
            return x+a*cos(angle)-b*sin(angle), y+a*sin(angle)+b*cos(angle)
        self.stroke([point(tau*i/300) for i in range(301)], ink, weight)

    def star(self, x, y, r, ink):
        for i in range(4):
            a = i*pi/2
            self.stroke([(x,y), (x+r*cos(a), y+r*sin(a))], ink, .55)
        self.disk(x,y,r*.27,ink)


def orbits(ink, paper, accent):
    p = Plate(210, 248)
    x,y = 105,124
    rand = Random(901)
    for _ in range(185):
        a, r = rand.random()*tau, rand.random()**.5
        p.disk(x+98*r*cos(a), y+119*r*sin(a), rand.uniform(.12,.56), paper+'B8')
    for radius in (31, 53, 74, 89, 94):
        p.ellipse(x,y,radius,radius,accent+'7F',.27)
    for i in range(120):
        t = i*tau/120
        r = 89 if i%10 == 0 else 91.5 if i%5 == 0 else 93
        p.stroke([(x+j*cos(t), y+j*sin(t)) for j in (r,94)], paper+'D5', .38)
    for w,h,angle in ((113,39,-.87), (110,42,.95), (97,17,-.22)):
        p.ellipse(x,y,w,h,accent+'AF',.4,angle)
    for a in (0, pi/2, pi, 3*pi/2):
        p.star(x+94*cos(a), y+94*sin(a), 4.6, paper)
    for cx,cy,r in ((42,40,3.7),(174,70,2.1),(51,186,2.8),(168,207,5.1),(127,15,2.4)):
        p.star(cx,cy,r,accent)
    p.ellipse(52,72,8,8,accent,.52)
    p.ellipse(52,72,12,3,accent,.72,-.65)
    return p.image


def rose_frame(ink, paper, accent):
    p = Plate(214, 340)
    for offset, width in ((7,.5), (9,.23)):
        p.stroke([(offset,offset),(214-offset,offset),(214-offset,340-offset),
                  (offset,340-offset),(offset,offset)], ink, width)
    for sx in (1,-1):
        for sy in (1,-1):
            def flip(x,y,sx=sx,sy=sy):
                return (x if sx==1 else 214-x, y if sy==1 else 340-y)
            def branch(t):
                return (13+67*t, 35-19*sin(t*pi*.81)-8*t)
            for vertical in (False, True):
                def pos(t,vertical=vertical):
                    x,y = branch(t)
                    return flip(y,x) if vertical else flip(x,y)
                p.stroke([pos(i/100) for i in range(101)],ink,.48)
                for k in range(2,10):
                    t = k/11
                    x,y = pos(t)
                    u,v = pos(t+.01)
                    w = .56 if k%2 else -.57
                    a,b = u-x, v-y
                    dx,dy = 9*(a*cos(w)-b*sin(w)),9*(b*cos(w)+a*sin(w))
                    for s in (-1,1):
                        p.stroke([(x+dx*j/20-s*dy*.18*sin(pi*j/20),
                                   y+dy*j/20+s*dx*.18*sin(pi*j/20)) for j in range(21)], ink, .41)
            x,y=flip(23,23)
            for i in range(8):
                a = i*tau/8
                p.ellipse(x+4*cos(a),y+4*sin(a),4,1.95,ink,.42,a)
            p.disk(x,y,2.5,ink)
            p.star(*flip(32,40),2.2,ink)
            p.star(*flip(40,32),1.7,ink)
    return p.image


def rosette(ink, paper, accent):
    p = Plate(180,180)
    for n in range(48):
        t = n*tau/48
        p.ellipse(90+74*cos(t),90+74*sin(t),13,4.1,ink+'C5',.39,t)
        p.disk(90+89*cos(t),90+89*sin(t),.62,ink)
    p.disk(90,90,72,paper)
    for r,w in ((73,.87),(70,.45),(68,.32)):
        p.ellipse(90,90,r,r,ink,w)
    return p.image


def screen(ink, paper, accent):
    p = Plate(210,216)
    for j in range(40):
        for i in range(39):
            x,y = 5.65*(i+.5*(j%2)), j*5.65
            p.disk(x,y, max(.2, 2.5-.017*abs(100-x)-.009*y), ink+'B4')
    return p.image


def stamp(ink, paper, accent):
    p = Plate(100,118)
    p.draw.rectangle((0,0,p.image.width,p.image.height),fill=paper)
    for x in range(5,100,9):
        for y in (0,118):
            p.disk(x,y,2.1,accent)
    for y in range(5,118,9):
        for x in (0,100):
            p.disk(x,y,2.1,accent)
    p.stroke([(6,6),(94,6),(94,112),(6,112),(6,6)],ink,.65)
    p.disk(50,52,41,accent)
    for i in range(6):
        p.stroke([(15+j,97+2.55*i+2*sin(j*.18)) for j in range(70)],ink,.6)
    return p.image
