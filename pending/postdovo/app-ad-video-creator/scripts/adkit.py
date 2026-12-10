"""adkit: helpers for building portrait (1080x1920) app ads from store screenshots.

Import from your scene script:
    import sys; sys.path.insert(0, "<skill>/scripts"); from adkit import *

Brand (always from the person's resources, see SKILL.md Step 2)
    auto_brand(screens, icon)           -> measured colour draft + palette
    text_colors(img, box)               -> exact fill / gradient / outline of a real headline
    pick(img, box)                      -> colour of a region (button, card, background)
    font_compare(img, box, text, fams)  -> real text vs candidate Google fonts, to match by eye
    load_font(family_or_path, weight)   -> any Google font (installed from npm) or the person's file
    set_brand(dict) / BRAND             -> what every helper below uses
    brand_card(path, palette)           -> one image to check the brand

Main pieces
    cutout(img, box, ...)               -> transparent RGBA of one element, background removed
    contact_sheet(dict, path)           -> check every cutout on magenta before animating
    fancy(text, size, ...)              -> headline image (gradient fill, outline, shadow)
    put(frame, img, cx, cy, s, rot, alpha, sx)  -> composite centered, scaled, rotated
    popS / back / bounce / ease         -> easing helpers (popS = pop-in scale over time)
    burst(frame, t, t0, cx, cy)         -> sparkle burst
    make_bg(top, bottom, clouds, hill)  -> background function bg(t)
    phone(frame, screen_img, cx, cy, landscape=True) + PhoneSpec -> phone mockup with a live screen
    chip(text, checked_p)               -> checklist pill with animated tick
    erase(img, [(alpha, (x0, y0))], col)-> remove an element from a screenshot (fill from a clean column)
    render_segments(frame_fn, cuts, outdir)  -> one MP4 per segment, then concat (see join())
    preview(frame_fn, times, outdir)    -> stills to check before the full render
"""
import os, math, subprocess, sys, io, json, re, tarfile, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30

# ---------------------------------------------------------------- fonts
FONT_DIR = os.path.expanduser("~/.adkit_fonts")
EMOJI = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
def https_open(url, timeout):
    """urlopen with certificate checking always on. Tries the system certificates first (this also honours
    SSL_CERT_FILE, which sandboxes behind a proxy rely on), then the certifi bundle if it is installed, because some
    Python installs (notably python.org builds on macOS) ship without root certificates."""
    import ssl, urllib.error
    contexts = [ssl.create_default_context()]
    try:
        import certifi
        contexts.append(ssl.create_default_context(cafile=certifi.where()))
    except ImportError:
        pass
    for ctx in contexts:
        try:
            return urllib.request.urlopen(url, timeout=timeout, context=ctx)
        except urllib.error.URLError as e:
            if not isinstance(getattr(e, "reason", None), ssl.SSLCertVerificationError): raise
    sys.exit("Python cannot verify HTTPS certificates here. Fix it once with:\n"
             "    python3 -m pip install certifi\n"
             "(on macOS with a python.org Python you can instead run 'Install Certificates.command' from the Python folder in Applications)")

def _install_font_package(slug, d):
    """Download @expo-google-fonts/<slug> from the npm registry (https, no npm needed) and unpack only its
    font files into <d>/package/<weight>/..., refusing any path that would land outside <d>."""
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", slug):
        raise ValueError(f"not a Google Fonts family name: {slug!r}")
    with https_open(f"https://registry.npmjs.org/@expo-google-fonts%2f{slug}/latest", 60) as r:
        tarball = json.load(r)["dist"]["tarball"]
    if not tarball.startswith("https://registry.npmjs.org/"): raise ValueError("unexpected download address")
    with https_open(tarball, 180) as r:
        data = r.read()
    os.makedirs(d, exist_ok=True)
    root = os.path.realpath(d)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        for m in tar.getmembers():
            if not m.isfile() or not m.name.lower().endswith((".ttf", ".otf")): continue
            dest = os.path.realpath(os.path.join(d, m.name))
            if not dest.startswith(root + os.sep): continue
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with tar.extractfile(m) as src, open(dest, "wb") as out: out.write(src.read())
    if not os.path.isdir(f"{d}/package"): raise FileNotFoundError(f"no font files in the npm package for {slug}")
def load_font(family, weight=700):
    """Path to a font file. `family` is either a path to the person's .ttf/.otf, or a Google Fonts
    family name ("Baloo 2", "Inter", "Montserrat"...), installed on demand from npm
    (@expo-google-fonts/<slug>). Picks the available weight closest to `weight`, never italic."""
    if family and os.path.isfile(family): return family
    slug = family.lower().replace(" ", "-")
    d = f"{FONT_DIR}/{slug}"
    if not os.path.isdir(f"{d}/package"):
        _install_font_package(slug, d)
    import glob, re
    best = None
    for f in glob.glob(f"{d}/package/*/*.ttf"):
        if "Italic" in f: continue
        m = re.match(r"(\d+)", os.path.basename(os.path.dirname(f)))
        w = int(m.group(1)) if m else 400
        if best is None or abs(w-weight) < abs(best[0]-weight): best = (w, f)
    if not best: raise FileNotFoundError(f"no font files for {family}")
    return best[1]

# ---------------------------------------------------------------- brand
# Everything visual reads BRAND. Fill it from the person's own resources (see SKILL.md, Step 2):
# auto_brand() proposes colours measured from their screenshots + icon; Claude sets the fonts and
# text style by LOOKING at the screenshots (or uses the brand font / guide the person gave).
BRAND = {
    "font_head": None, "font_body": None,          # Google family name or path to the person's font file
    "head_weight": 700, "body_weight": 600,
    "case": "as-is",                                # as-is | upper
    "text_style": "outline-gradient",               # outline-gradient | outline | shadow | plain
    "head_top": (255, 236, 92), "head_bottom": (255, 160, 24), "head_outline": (140, 28, 8),
    "sub_fill": (255, 255, 255), "sub_outline": (24, 62, 140),
    "bg_top": (66, 150, 240), "bg_bottom": (160, 222, 245),
    "accent": (255, 200, 40), "dark": (30, 33, 46), "light": (255, 255, 255),
    "radius": 46, "decor": [], "motion": "bouncy",   # decor: clouds, hill(+hill colours) ; motion: bouncy | smooth | snappy
    "hill": None,
}
_fonts = {}
def _font(kind):
    fam = BRAND["font_head"] if kind == "head" else (BRAND["font_body"] or BRAND["font_head"])
    w = BRAND["head_weight"] if kind == "head" else BRAND["body_weight"]
    if not fam: raise RuntimeError("BRAND font not set: choose a font from the person's resources first (SKILL.md Step 2)")
    k = (fam, w)
    if k not in _fonts: _fonts[k] = load_font(fam, w)
    return _fonts[k]

def set_brand(b):
    """update BRAND from a dict (e.g. json.load(open('brand.json'))); lists become tuples"""
    for k, v in b.items(): BRAND[k] = tuple(v) if isinstance(v, list) and k not in ("decor",) and v and isinstance(v[0], (int, float)) else v
    _tc.clear()

def _kmeans(px, k, it=12):
    rng = np.random.default_rng(1); c = px[rng.choice(len(px), k, replace=False)].astype(float)
    for _ in range(it):
        lab = ((px[:, None]-c[None])**2).sum(-1).argmin(1)
        for j in range(k):
            if (lab == j).any(): c[j] = px[lab == j].mean(0)
    return c, np.bincount(lab, minlength=k)/len(lab)

def _sat(c):
    mx, mn = max(c), min(c); return 0 if mx == 0 else (mx-mn)/mx
def _lum(c): return .2126*c[0]+.7152*c[1]+.0722*c[2]
def _mix(a, b, t): return tuple(int(a[i]*(1-t)+b[i]*t) for i in range(3))
def contrast(a, b):
    def L(c):
        v = [x/255 for x in c]; v = [x/12.92 if x <= .03928 else ((x+.055)/1.055)**2.4 for x in v]
        return .2126*v[0]+.7152*v[1]+.0722*v[2]
    la, lb = L(a), L(b); return (max(la, lb)+.05)/(min(la, lb)+.05)

def auto_brand(screens, icon=None):
    """Measure colours from the person's screenshots + icon. Returns (brand_dict, palette).
    Fonts and text_style are NOT guessed here: Claude chooses them by looking at the images."""
    px = []
    for im in screens+([icon] if icon is not None else []):
        t = im.convert("RGB"); t.thumbnail((160, 160)); px.append(np.asarray(t).reshape(-1, 3))
    px = np.concatenate(px).astype(float)
    cen, share = _kmeans(px, 12)
    pal = sorted([{"rgb": tuple(int(x) for x in c), "share": round(float(s), 3), "sat": round(_sat(c), 2), "lum": int(_lum(c))}
                  for c, s in zip(cen, share)], key=lambda d: -d["share"])
    # background: median of top and bottom bands of the screenshots
    tops, bots = [], []
    for im in screens:
        a = np.asarray(im.convert("RGB"))
        tops.append(np.median(a[: max(2, a.shape[0]//12)].reshape(-1, 3), 0)); bots.append(np.median(a[-max(2, a.shape[0]//12):].reshape(-1, 3), 0))
    bg_top = tuple(int(x) for x in np.median(tops, 0)); bg_bot = tuple(int(x) for x in np.median(bots, 0))
    vivid = [p for p in pal if p["sat"] > .45 and 60 < p["lum"] < 235]
    vivid.sort(key=lambda p: -(p["share"]*(1+p["sat"])))
    bg_mid = _mix(bg_top, bg_bot, .5)
    accent = next((p["rgb"] for p in vivid if contrast(p["rgb"], bg_mid) > 1.6), vivid[0]["rgb"] if vivid else (255, 200, 40))
    dark = min(pal, key=lambda p: p["lum"])["rgb"]; light = max(pal, key=lambda p: p["lum"])["rgb"]
    if _lum(dark) > 90: dark = _mix(accent, (0, 0, 0), .7)
    outline = _mix(accent, (0, 0, 0), .55)
    b = dict(bg_top=bg_top, bg_bottom=bg_bot, accent=accent, dark=dark, light=light,
             head_top=_mix(accent, (255, 255, 255), .35), head_bottom=accent, head_outline=outline,
             sub_fill=(255, 255, 255) if _lum(bg_mid) < 170 else dark, sub_outline=dark if _lum(bg_mid) < 170 else (255, 255, 255))
    return b, pal

def pick(img, box):
    """median colour of a region of the person's image, e.g. a button, a background patch"""
    a = np.asarray(img.convert("RGB").crop(box)).reshape(-1, 3)
    return tuple(int(x) for x in np.median(a, 0))

def text_colors(img, box):
    """Read the styling of a headline in a screenshot: give the box around the text.
    Returns dict(fill_top, fill_bottom, outline, has_outline). Background = colours on the box border."""
    a = np.asarray(img.convert("RGB").crop(box)).astype(float); h, w, _ = a.shape
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bgc, _s = _kmeans(border, 4)
    d = np.sqrt(((a[:, :, None]-bgc[None, None])**2).sum(-1)).min(-1)
    ys, xs = np.nonzero(d > 60)
    if len(ys) < 50: return None
    px = a[ys, xs]; cen, share = _kmeans(px, 4)
    lums = [_lum(c) for c in cen]
    order = np.argsort(lums)
    darkest = cen[order[0]]; bright = cen[order[-1]]
    has_outline = _lum(darkest) < 110 and share[order[0]] > .08 and _lum(bright)-_lum(darkest) > 80
    fillmask = np.sqrt(((px-darkest)**2).sum(-1)) > 60
    fy = ys[fillmask]; fp = px[fillmask]
    lo, hi = np.percentile(fy, 30), np.percentile(fy, 70)
    top = tuple(int(x) for x in np.median(fp[fy <= lo], 0)); bot = tuple(int(x) for x in np.median(fp[fy >= hi], 0))
    return {"fill_top": top, "fill_bottom": bot, "outline": tuple(int(x) for x in darkest), "has_outline": bool(has_outline)}

def font_compare(img, box, text, candidates, path="font_compare.jpg", weight=800):
    """Put a crop of the app's real text (box) above the same words set in each candidate Google font,
    so the closest match can be chosen by eye. candidates: ["Baloo 2", "Fredoka", "Nunito", ...]"""
    crop = img.convert("RGB").crop(box); crop.thumbnail((1000, 160))
    rows = [crop]
    for fam in candidates:
        try: f = ImageFont.truetype(load_font(fam, weight), 90)
        except Exception as e: print("skip", fam, e); continue
        r = Image.new("RGB", (1000, 150), (255, 255, 255)); d = ImageDraw.Draw(r)
        d.text((20, 75), text, font=f, fill=(20, 20, 20), anchor="lm")
        d.text((990, 140), fam, font=ImageFont.truetype(load_font(fam, 400), 26), fill=(200, 0, 0), anchor="rb"); rows.append(r)
    out = Image.new("RGB", (1000, sum(r.height+10 for r in rows)), (230, 230, 230)); y = 0
    for r in rows: out.paste(r, (0, y)); y += r.height+10
    out.save(path, quality=90); return path

def brand_card(path, palette=None, sample="Your App Headline"):
    """one image showing the brand: swatches, headline + sub in the chosen font/style, a chip, the bg.
    Show it to the person with the preview."""
    fr = gradient(BRAND["bg_top"], BRAND["bg_bottom"]).crop((0, 0, W, 900))
    put(fr, fancy(sample, 110), W/2, 140); put(fr, fancy("Supporting line in the body font", 56, sub=True), W/2, 260)
    put(fr, chip("Checklist item", 1), 360, 380)
    sw = [("bg top", BRAND["bg_top"]), ("bg bottom", BRAND["bg_bottom"]), ("accent", BRAND["accent"]), ("dark", BRAND["dark"]),
          ("light", BRAND["light"]), ("head", BRAND["head_bottom"]), ("outline", BRAND["head_outline"])]
    d = ImageDraw.Draw(fr); f = ImageFont.truetype(_font("body"), 26)
    for i, (n, c) in enumerate(sw):
        x = 40+i*145; d.rounded_rectangle([x, 470, x+125, 580], 18, fill=tuple(c)+(255,), outline=(255, 255, 255, 255), width=3)
        d.text((x, 590), n, font=f, fill=(255, 255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0, 255))
    if palette:
        for i, p in enumerate(palette[:12]):
            x = 40+i*85; d.rectangle([x, 680, x+70, 750], fill=tuple(p["rgb"])+(255,))
        d.text((40, 760), "measured palette (screens + icon), most common first", font=f, fill=(255, 255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0, 255))
    d.text((40, 830), f"head: {BRAND['font_head']} {BRAND['head_weight']} | body: {BRAND['font_body'] or BRAND['font_head']} | {BRAND['text_style']} | motion: {BRAND['motion']}",
           font=f, fill=(255, 255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0, 255))
    fr.convert("RGB").save(path, quality=90); return path

# ---------------------------------------------------------------- easing
def clamp(x, a=0, b=1): return max(a, min(b, x))
def ease(t): t = clamp(t); return 4*t*t*t if t < .5 else 1-(-2*t+2)**3/2
def back(t):
    t = clamp(t); c1 = 1.9; c3 = c1+1; return 1+c3*(t-1)**3+c1*(t-1)**2
def bounce(t):
    t = clamp(t); n, d = 7.5625, 2.75
    if t < 1/d: return n*t*t
    if t < 2/d: t -= 1.5/d; return n*t*t+.75
    if t < 2.5/d: t -= 2.25/d; return n*t*t+.9375
    t -= 2.625/d; return n*t*t+.984375
def popS(t, t0, d=.4):
    """scale for a pop-in starting at t0, shaped by BRAND['motion']:
    bouncy = overshoot, smooth = eased, no overshoot, snappy = fast and slight overshoot"""
    if t < t0: return 0
    m = BRAND.get("motion", "bouncy")
    if m == "smooth": return .6+.4*ease((t-t0)/(d*1.2))
    if m == "snappy": p = clamp((t-t0)/(d*.6)); return 1+.08*math.sin(p*math.pi)*(1-p) if p < 1 else 1.0
    return back((t-t0)/d)

# ---------------------------------------------------------------- cutouts
def cutout(img, box, tol=38, holes=False, largest=False, extra_bg=None, keep=None):
    """Cut one element out of a screenshot.

    Background colour is learned from the crop's border (several clusters, so gradients work).
    Only background connected to the border is removed (protects same-coloured parts inside
    the element) unless holes=True (then enclosed areas of the MAIN background colour also go,
    e.g. the hole in an 'a' or the empty half of a star; eyes and teeth are kept).
    Leave ~20 px of background around the element in `box`: if the element touches the crop
    edge, its colours may be mistaken for background.
    largest=True keeps only big blobs (drops specks, flowers, bits of other objects).
    extra_bg: list of RGB colours to also treat as background (e.g. a grass green).
    keep: function(r,g,b)->bool mask of pixels that must never be removed.
    ALWAYS check the result with contact_sheet(): a too-wide colour rule once erased a
    character's green shoes.
    """
    im = img.crop(box).convert("RGB")
    a = np.asarray(im).astype(int)
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    # cluster the border colours; ignore rare clusters (they are usually the element itself touching the edge)
    cols = border[np.random.default_rng(0).choice(len(border), min(600, len(border)), replace=False)].astype(float)
    centers = cols[np.linspace(0, len(cols)-1, 8).astype(int)].copy()
    for _ in range(10):
        lab = ((cols[:, None, :]-centers[None])**2).sum(-1).argmin(1)
        for k in range(len(centers)):
            if (lab == k).any(): centers[k] = cols[lab == k].mean(0)
    share = np.bincount(lab, minlength=len(centers))/len(lab)
    order = np.argsort(-share)
    bgc = centers[[k for k in order if share[k] >= .04]]
    main = centers[order[0]]
    if extra_bg: bgc = np.vstack([bgc, np.array(extra_bg, float)])
    dist = np.sqrt(((a[:, :, None, :]-bgc[None, None])**2).sum(-1)).min(-1)
    m = dist < tol
    if keep is not None: m &= ~keep(a[..., 0], a[..., 1], a[..., 2])
    import scipy.ndimage as ndi
    lab_, n = ndi.label(m)
    border_ids = set(np.unique(np.concatenate([lab_[0], lab_[-1], lab_[:, 0], lab_[:, -1]]))) - {0}
    outside = np.isin(lab_, list(border_ids))
    if holes:   # also remove enclosed areas, but only ones matching the MAIN background colour (keeps eyes, teeth)
        near_main = np.sqrt(((a-main)**2).sum(-1)) < tol
        outside |= m & near_main
    m = outside
    fg = ~m
    if largest:
        lab2, n2 = ndi.label(ndi.binary_opening(fg, iterations=2))
        if n2:
            sizes = ndi.sum(np.ones_like(lab2), lab2, range(1, n2+1))
            ok = [i+1 for i, s in enumerate(sizes) if s > .15*sizes.max()]
            fg &= ndi.binary_dilation(np.isin(lab2, ok), iterations=3)
    alpha = Image.fromarray((fg*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1))
    o = im.convert("RGBA"); o.putalpha(alpha); return o

def rect(img, box, radius=0):
    """plain rectangular crop (cards, UI panels), optional rounded corners"""
    o = img.crop(box).convert("RGBA")
    if radius: o.putalpha(rounded_mask(o.size, radius))
    return o

def rounded_mask(size, r):
    m = Image.new("L", size); ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0]-1, size[1]-1], r, fill=255); return m

def contact_sheet(items, path, cell=260, cols=6):
    items = list(items.items())
    sheet = Image.new("RGB", (cols*cell, ((len(items)+cols-1)//cols)*cell), (255, 0, 255))
    d = ImageDraw.Draw(sheet)
    for i, (n, im) in enumerate(items):
        t = im.copy(); t.thumbnail((cell-10, cell-30))
        sheet.paste(t, ((i % cols)*cell+5, (i//cols)*cell+5), t)
        d.text(((i % cols)*cell+5, (i//cols)*cell+cell-22), n, fill=(0, 0, 0))
    sheet.save(path)

def erase(img, pairs, col):
    """remove elements from a screenshot: pairs = [(alpha_L_image, (x0, y0))]; each row is
    filled with the colour found at x=col (a clean background column)."""
    a = np.asarray(img.convert("RGB")).copy()
    for alpha, (x0, y0) in pairs:
        m = np.asarray(alpha.filter(ImageFilter.MaxFilter(9))) > 10
        ys, xs = np.nonzero(m); a[ys+y0, xs+x0] = a[ys+y0, col]
    return Image.fromarray(a)

def fit(im, w=None, h=None):
    s = (w/im.width) if w else (h/im.height)
    return im.resize((max(1, int(im.width*s)), max(1, int(im.height*s))), Image.LANCZOS)

# ---------------------------------------------------------------- drawing
def put(fr, im, cx, cy, s=1.0, rot=0.0, alpha=1.0, sx=None):
    if s <= .01 or alpha <= .01: return
    w = max(1, int(im.width*(s if sx is None else sx))); h = max(1, int(im.height*s))
    if w < 2: return
    o = im.resize((w, h), Image.BICUBIC) if (w, h) != im.size else im
    if rot: o = o.rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 1:
        o = o.copy(); o.putalpha(o.getchannel("A").point(lambda v: int(v*alpha)))
    fr.alpha_composite(o, (int(cx-o.width/2), int(cy-o.height/2)))

_tc = {}
def fancy(txt, size, maxw=980, sub=False, fill=None, fill2=None, outline=None, style=None):
    """text image in the BRAND font and text style. sub=True -> body font, BRAND sub colours.
    Override colours per call with fill / fill2 (gradient bottom) / outline, or style."""
    if BRAND.get("case") == "upper": txt = txt.upper()
    style = style or (("outline" if BRAND["text_style"] == "outline-gradient" else BRAND["text_style"]) if sub else BRAND["text_style"])
    if sub: fill = fill or BRAND["sub_fill"]; fill2 = fill2 or fill; outline = outline or BRAND["sub_outline"]
    else: fill = fill or BRAND["head_top"]; fill2 = fill2 or (BRAND["head_bottom"] if style == "outline-gradient" else fill); outline = outline or BRAND["head_outline"]
    k = (txt, size, maxw, sub, fill, fill2, outline, style, BRAND["font_head"], BRAND["font_body"])
    if k in _tc: return _tc[k]
    fpath = _font("body" if sub else "head")
    while True:
        f = ImageFont.truetype(fpath, size)
        sw = 0 if style in ("shadow", "plain") else (max(5, size//10) if sub else max(6, size//11))
        bb = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), txt, font=f, stroke_width=sw)
        if bb[2]-bb[0] <= maxw or size < 36: break
        size -= 4
    pad = 30; w, h = bb[2]-bb[0]+2*pad, bb[3]-bb[1]+2*pad; org = (pad-bb[0], pad-bb[1])
    mf = Image.new("L", (w, h)); ImageDraw.Draw(mf).text(org, txt, font=f, fill=255)
    ms = Image.new("L", (w, h)); ImageDraw.Draw(ms).text(org, txt, font=f, fill=255, stroke_width=sw, stroke_fill=255)
    o = Image.new("RGBA", (w, h))
    if style != "plain":
        sh = (ms if sw else mf).filter(ImageFilter.GaussianBlur(0 if sw else 6))
        o.paste(Image.new("RGBA", (w, h-8), (0, 0, 0, 110 if sw else 140)), (0, 8), sh.crop((0, 0, w, h-8)))
    if sw: o.paste(Image.new("RGBA", (w, h), tuple(outline)+(255,)), (0, 0), ms)
    g = np.zeros((h, w, 4), np.uint8); tt = np.linspace(0, 1, h)[:, None]
    for c in range(3): g[..., c] = fill[c]*(1-tt)+fill2[c]*tt
    g[..., 3] = 255
    o.paste(Image.fromarray(g, "RGBA"), (0, 0), mf)
    _tc[k] = o; return o

def emoji(ch, size):
    f = ImageFont.truetype(EMOJI, 109)
    im = Image.new("RGBA", (160, 160)); ImageDraw.Draw(im).text((80, 80), ch, font=f, embedded_color=True, anchor="mm")
    return fit(im.crop(im.getbbox()), w=size)

def sparkle(size=70, color=(255, 214, 60)):
    im = Image.new("RGBA", (200, 200)); d = ImageDraw.Draw(im)
    pts = []
    for i in range(10):
        r = 95 if i % 2 == 0 else 40; a = math.pi/2 + i*math.pi/5
        pts.append((100+r*math.cos(a), 100-r*math.sin(a)))
    d.polygon(pts, fill=color+(255,), outline=(150, 70, 0, 255))
    return fit(im, w=size)
def _spark(): return sparkle(70, tuple(BRAND["accent"]))

def burst(fr, t, t0, cx, cy, n=10, dist=300, dur=.7, star=None):
    if not (t0 <= t <= t0+dur): return
    p = (t-t0)/dur; star = star or _spark()
    for i in range(n):
        a = 2*math.pi*i/n+.3; d = dist*ease(p)
        put(fr, star, cx+math.cos(a)*d, cy+math.sin(a)*d, .6+.6*(1-p), rot=p*200, alpha=1-p**2)

# ---------------------------------------------------------------- backgrounds
def _cloud(scale):
    c = Image.new("RGBA", (int(360*scale), int(170*scale))); d = ImageDraw.Draw(c)
    for dx, dy, r in [(90, 100, 60), (160, 70, 75), (240, 100, 60), (170, 115, 55)]:
        d.ellipse([(dx-r)*scale, (dy-r)*scale, (dx+r)*scale, (dy+r)*scale], fill=(255, 255, 255, 120))
    return c.filter(ImageFilter.GaussianBlur(2))

def gradient(top, bottom):
    tt = np.linspace(0, 1, H)[:, None]
    g = np.array(top, float)*(1-tt)+np.array(bottom, float)*tt
    return Image.fromarray(np.repeat(g[:, None, :], W, 1).astype(np.uint8)).convert("RGBA")

def make_bg(top=None, bottom=None, clouds=None, hill=None):
    """returns bg(t). Defaults come from BRAND (bg_top/bg_bottom measured from the screenshots).
    Clouds / hill only if BRAND['decor'] lists them, i.e. the screenshots themselves have them."""
    top = top or BRAND["bg_top"]; bottom = bottom or BRAND["bg_bottom"]
    if clouds is None: clouds = "clouds" in BRAND.get("decor", [])
    if hill is None and "hill" in BRAND.get("decor", []): hill = BRAND.get("hill") or ((96, 180, 52), (118, 196, 62))
    base = gradient(top, bottom)
    cl = [(_cloud(1.0), 80, 520, 14), (_cloud(.7), 700, 300, 22), (_cloud(1.2), 600, 1450, 10), (_cloud(.8), -50, 1150, 18)] if clouds else []
    hl = None
    if hill:
        hl = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(hl)
        d.ellipse([-400, 1640, 1480, 2400], fill=tuple(hill[0])+(255,))
        d.ellipse([-300, 1680, 1380, 2400], fill=tuple(hill[1])+(255,))
    def bg(t):
        fr = base.copy()
        for c, x, y, sp in cl: fr.alpha_composite(c, (int((x+t*sp) % (W+400)-300), y))
        if hl: fr.alpha_composite(hl)
        return fr
    return bg

# ---------------------------------------------------------------- phone mockup
class PhoneSpec:
    def __init__(self, landscape=True, screen_w=None):
        if landscape: self.sw, self.sh = (screen_w or 980), int((screen_w or 980)*0.4624)   # ~19.5:9
        else: self.sw = screen_w or 560; self.sh = int(self.sw*2.1667)
        self.bez = 24; pw, ph = self.sw+2*self.bez, self.sh+2*self.bez
        f = Image.new("RGBA", (pw+60, ph+70)); d = ImageDraw.Draw(f)
        sh = Image.new("L", f.size); ImageDraw.Draw(sh).rounded_rectangle([30, 45, 30+pw, 45+ph], 70, fill=110)
        f.paste((10, 20, 50, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(16)))
        d.rounded_rectangle([30, 30, 30+pw, 30+ph], 70, fill=(22, 22, 30, 255))
        d.rounded_rectangle([34, 34, 26+pw, 26+ph], 66, outline=(70, 70, 85, 255), width=3)
        self.frame = f; self.mask = rounded_mask((self.sw, self.sh), 46)
    def screen_from(self, screenshot):
        """fit a screenshot to the screen (cover-crop, centred)"""
        s = max(self.sw/screenshot.width, self.sh/screenshot.height)
        im = screenshot.resize((int(screenshot.width*s)+1, int(screenshot.height*s)+1), Image.LANCZOS)
        x = (im.width-self.sw)//2; y = (im.height-self.sh)//2
        return im.crop((x, y, x+self.sw, y+self.sh)).convert("RGBA")
    def draw(self, fr, screen, cx, cy, s=1.0, rot=0.0, alpha=1.0):
        f = self.frame.copy(); sc = screen.copy(); sc.putalpha(self.mask)
        f.alpha_composite(sc, (30+self.bez, 30+self.bez)); put(fr, f, cx, cy, s, rot=rot, alpha=alpha)

# ---------------------------------------------------------------- UI bits
def chip(text, checked_p, w=640, h=96, size=50):
    """checklist pill in brand colours (light card, dark text, accent tick), BRAND radius"""
    im = Image.new("RGBA", (w+20, h+20)); d = ImageDraw.Draw(im); r_ = min(h//2, BRAND.get("radius", 46))
    d.rounded_rectangle([10, 14, 10+w, 14+h], r_, fill=tuple(BRAND["dark"])+(70,))
    d.rounded_rectangle([10, 8, 10+w, 8+h], r_, fill=tuple(BRAND["light"])+(255,))
    d.text((110, 8+h/2), text.upper() if BRAND.get("case") == "upper" else text, font=ImageFont.truetype(_font("body"), size), fill=tuple(BRAND["dark"]), anchor="lm")
    cx, cy, r = 62, 8+h/2, 32
    d.ellipse([cx-r, cy-r, cx+r, cy+r], fill=_mix(BRAND["light"], BRAND["dark"], .15))
    if checked_p > 0:
        rr = r*back(checked_p); d.ellipse([cx-rr, cy-rr, cx+rr, cy+rr], fill=tuple(BRAND["accent"]))
        if checked_p > .4: d.line([(cx-14, cy+1), (cx-4, cy+12), (cx+16, cy-12)], fill=(255, 255, 255) if _lum(BRAND["accent"]) < 170 else tuple(BRAND["dark"]), width=8, joint="curve")
    return im

def tap(fr, t, t0, x, y, dur=.6):
    """finger-tap ripple at (x, y)"""
    if not (t0 <= t <= t0+dur): return
    p = (t-t0)/dur; d = ImageDraw.Draw(fr)
    r = 20+70*ease(p); a = int(200*(1-p))
    d.ellipse([x-r, y-r, x+r, y+r], outline=(255, 255, 255, a), width=8)
    d.ellipse([x-22, y-22, x+22, y+22], fill=(255, 255, 255, int(220*(1-p*.5))))

def counter_text(value, t, t0, dur, fmt="{:,.0f}"):
    return fmt.format(value*ease((t-t0)/dur)) if t < t0+dur else fmt.format(value)

# ---------------------------------------------------------------- render
def preview(frame_fn, times, outdir="preview", tile=True):
    os.makedirs(outdir, exist_ok=True); ims = []
    for i, t in enumerate(times):
        im = frame_fn(t).convert("RGB"); im.save(f"{outdir}/{i:02d}_{t:.1f}s.jpg", quality=85); ims.append(im)
    if tile:
        m = Image.new("RGB", (len(ims)*364, 646), "black")
        for i, im in enumerate(ims): m.paste(im.resize((360, 640)), (i*364, 0))
        m.save(f"{outdir}/strip.jpg", quality=85)
    return f"{outdir}/strip.jpg"

def render_segments(frame_fn, cuts, outdir="segments", only=None):
    """one H.264 file per segment [cuts[i], cuts[i+1]); same size/fps/encoder for all."""
    os.makedirs(outdir, exist_ok=True)
    for i in range(len(cuts)-1):
        if only is not None and i not in only: continue
        a, b = cuts[i], cuts[i+1]; n = int(round((b-a)*FPS)); name = f"{outdir}/{i:02d}.mp4"; tmp = name+".tmp.mp4"
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                              "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", tmp], stdin=subprocess.PIPE)
        for k in range(n): p.stdin.write(frame_fn(a+k/FPS).convert("RGB").tobytes())
        p.stdin.close()
        if p.wait() != 0: sys.exit(f"segment {i} failed")
        os.replace(tmp, name); print("segment", i, "done", flush=True)

def join(outdir, out_mp4):
    files = sorted(f for f in os.listdir(outdir) if f.endswith(".mp4") and ".tmp" not in f)
    with open(f"{outdir}/list.txt", "w") as fh:
        for f in files: fh.write(f"file '{os.path.abspath(os.path.join(outdir, f))}'\n")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{outdir}/list.txt", "-c", "copy", out_mp4], check=True)

def clip_frames(video, t0, dur, size, crop=None):
    """decode a stretch of a video (e.g. a gameplay recording) into PIL frames at FPS, resized to size"""
    vf = f"fps={FPS}," + (f"crop={crop}," if crop else "") + f"scale={size[0]}:{size[1]}:flags=lanczos"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-i", video, "-t", str(dur+.2), "-vf", vf,
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, size[1], size[0], 3)
    return [Image.fromarray(f).convert("RGBA") for f in fr]
