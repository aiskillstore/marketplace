"""Draw the same original diagram in the README and the self-contained search page."""
from math import exp
from pathlib import Path


MARK = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true">
<path fill="#65e1cc" d="M1 11 20 1 39 11 20 21Z"/>
<path fill="#fafcff" d="m1 16 19 10 19-10v6L20 32 1 22Z"/>
<path fill="#86add2" d="m1 27 19 10 19-10v4L20 41 1 31Z"/></svg>"""


def point(u, v, z=0):
    return f"{236 + 256*u - 174*v:.1f},{75 + 91*u + 106*v - z:.1f}"


def relief(u, v):
    return 147 * exp(-((u-.56)/.215)**2 - ((v-.45)/.234)**2) + \
        61 * exp(-((u-.21)/.22)**2 - ((v-.67)/.19)**2) + \
        38 * exp(-((u-.86)/.20)**2 - ((v-.68)/.16)**2)


def illustration():
    shapes = ['''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 554 350" aria-hidden="true">
<defs>
<linearGradient id="paper" x2=".35" y2="1"><stop stop-color="#113f5c"/><stop offset="1" stop-color="#0a2742"/></linearGradient>
<linearGradient id="ink" x1="0" x2="0" y1="0" y2="1" gradientUnits="userSpaceOnUse" gradientTransform="scale(1 270)">
<stop stop-color="#e2fffa"/><stop offset=".4" stop-color="#73f7d5"/><stop offset="1" stop-color="#2c9eaa"/></linearGradient>
</defs>
<g fill="none" stroke="#85bad4" stroke-width=".8">
<path opacity=".32" stroke-dasharray="3 6" d="M26 168 360 287 M17 211 283 48 M196 60 539 183 M281 297 529 143"/>
<path opacity=".5" d="M62 144v124M492 136v116M318 239v110M236 38v99"/>
<path opacity=".6" d="M57 156h10m-5-5v10m425-18h10m-5-5v10M231 50h10m-5-5v10M313 340h10m-5-5v10"/>''']
    for z in (-57, -30, 0):
        corners = [point(u, v, z) for u, v in [(0, 0), (1, 0), (1, 1), (0, 1)]]
        fill = 'url(#paper)' if not z else '#0d304c'
        shapes.append(f'<polygon points="{" ".join(corners)}" fill="{fill}" stroke="#92cbe1" stroke-width="1.1"/>')
        if z:
            for a, b in ((.07, .38), (.40, .85), (.87, .93)):
                shapes.append(f'<path d="M{point(a,.95,z)} L{point(b,.95,z)}" stroke="#517fa3" stroke-width="2"/>')
            for i in range(18):
                val = (i+1)/20
                shapes.append(f'<path d="M{point(.98,val,z)} L{point(.97 if i%4 else .946,val,z)}"/>')
    shapes.append('<g stroke-width=".65" stroke-opacity=".44">')
    for i in range(1, 20):
        v = i / 20
        shapes.append(f'<path d="M{point(0,v)} L{point(1,v)} M{point(v,0)} L{point(v,1)}"/>')
    shapes.append('</g>')
    # Opaque strips in depth order give the surface its hidden-line edges.
    for i in range(31):
        v = .04 + i * .92/30
        top, base = [], []
        for j in range(47):
            u = .04 + j * .92/46
            top.append(point(u, v, relief(u, v)))
            base.append(point(u, v))
        shapes.append(f'<polygon fill="#0c3149" stroke="none" points="{" ".join(top + base[::-1])}"/>')
        shapes.append(f'<polyline stroke="url(#ink)" stroke-width="1" points="{" ".join(top)}"/>')
        if i:
            shapes.append('<path stroke="url(#ink)" stroke-width=".85" d="' +
                          ' '.join(f'M{prev[j]} L{top[j]}' for j in range(0, 47, 2)) + '"/>')
        prev = top
    shapes.append('''<g stroke="#81d7cc" stroke-dasharray="3 5" stroke-opacity=".85">
<path d="M62 181V104l77-47M492 166V98l-68-24M318 272V134"/>
</g>
<g fill="#87f5d6" stroke="none"><circle cx="62" cy="181" r="3"/><circle cx="492" cy="166" r="3"/><circle cx="318" cy="272" r="3"/></g>
<path d="M302 26H389l21 15h50" stroke="#9fd5d5"/>
<circle cx="302" cy="26" r="4" fill="#f5cc89" stroke="none"/><circle cx="302" cy="26" r="9" stroke="#f5cc89" opacity=".55"/>
</g></svg>''')
    return '\n'.join(shapes)


def banner(english=False, mobile=False):
    w, h = (730, 245) if mobile else (1280, 338)
    size, label = (53, 23) if mobile else (78, 30)
    head = "Competition Assistant" if english else "竞赛助手"
    subtitle = "Award research and submission writing" if english else "获奖作品检索与参赛材料编排"
    x, y = (34, 38) if mobile else (68, 63)
    width = 326 if mobile else 492
    offset = w - width - (0 if mobile else 42)
    diagram = illustration().replace('<svg ', f'<svg x="{offset}" width="{width}" height="{h}" ')
    mark = MARK.replace('<svg ',f'<svg x="{x}" y="{y}" ')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">
<title>{head} · {subtitle}</title>
<defs><linearGradient id="navy" x2="1" y2=".35"><stop stop-color="#091c32"/><stop offset="1" stop-color="#103653"/></linearGradient></defs>
<rect width="{w}" height="{h}" rx="14" fill="url(#navy)"/>
{diagram}
{mark}
<g font-family="Inter,Segoe UI,Microsoft YaHei,PingFang SC,Noto Sans CJK SC,sans-serif">
<text x="{x + 51}" y="{y+25}" fill="#8ee3d3" font-size="{16 if mobile else 19}" letter-spacing="{2 if mobile else 3.8}" font-weight="600">{"OPEN SOURCE SKILL" if english else "COMPETITION ASSISTANT"}</text>
<text x="{x-2}" y="{h*(.57 if english else .59):.1f}" fill="#fff" font-weight="700" letter-spacing="{-1 if english else 3}" font-size="{size if not english else 56}">{head}</text>
<text x="{x}" y="{h*(.75 if english else .80):.1f}" fill="#d3e3ef" letter-spacing="1" font-size="{label if not english else 26}">{subtitle}</text>
</g></svg>
'''


def write_banners(root: Path):
    for name, en, mobile in [('masthead', False, False), ('masthead-mobile', False, True), ('masthead-en', True, False)]:
        (root / 'assets' / (name+'.svg')).write_bytes(banner(en, mobile).encode())
