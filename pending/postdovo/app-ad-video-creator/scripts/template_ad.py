"""Starting point for a story ad. Copy it next to the person's files, then customise.

It already works with ANY app: it puts each proof screenshot in a phone mockup (portrait video,
landscape or portrait phone chosen from the screenshot shape), adds the hook, reveal, checklist,
trust counter and CTA. Your job is to replace the plain screens in PROOF with animated ones
built from cutouts (see SKILL.md, "Animate the content"), then tune text and timing to the voiceover.

    python3 template_ad.py              -> first run drafts brand.json from the screenshots' colours
    python3 template_ad.py brand        -> brand_card.jpg (fonts, colours, text style: check it)
    python3 template_ad.py kit          -> "<App> Brand Kit.zip" to send the person (reuse next time)
    python3 template_ad.py preview      -> preview/strip.jpg  (look at it!)
    python3 template_ad.py render       -> segments/*.mp4 and ad_noaudio.mp4
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from adkit import *
from PIL import Image

# ------------------------------------------------------------------ fill these in
APP = "Zoolingo"
SHOTS = ["shot1.jpg", "shot2.jpg", "shot3.jpg"]          # 3 proof screens (full size)
ICON = "icon.png"
HOOK = ("Worried about", "screen time?", "Endless videos. Zero learning.")   # 2 headline lines + sub
REVEAL = ("What if screen time", "taught them?")
PROOF = ["Trace the ABCs", "Count & add", "Sing & speak"]   # headline per proof scene
CHECK = ["ABCs & tracing", "Numbers & math", "Songs in 16 languages"]
TRUST = (4, " Million+", "downloads worldwide")            # number, suffix, sub line
CTA = ("Download FREE", "Start learning today", "App Store  •  Google Play")
# timeline (seconds) - set these from the voiceover durations
T_REVEAL, T_PROOF, T_TRUST, T_CTA, T_END = 4.0, 7.4, 17.0, 20.6, 24.8
# ------------------------------------------------------------------

# ---- hard requirement: screenshots + logo ----
_missing = [p for p in SHOTS+[ICON] if not os.path.exists(p)]
if len(SHOTS) < 3 or _missing:
    sys.exit(f"Need at least 3 screenshots and the logo/app icon before anything else. Missing: {_missing or 'more screenshots'}. "
             "Ask the person for them (SKILL.md Step 1).")
if min(Image.open(ICON).size) < 256: print("WARNING: logo/icon is small (<256 px); ask for a bigger file.")
shots = [Image.open(p).convert("RGB") for p in SHOTS]
ALL_SHOTS = SHOTS   # list every screenshot the person gave (used to measure brand colours)

# ---- brand: from the person's resources, never a preset ----
import json
if not os.path.exists("brand.json"):
    b, pal = auto_brand([Image.open(p) for p in ALL_SHOTS], Image.open(ICON))
    b.update(font_head=None, font_body=None, text_style=None, motion=None, decor=[], case="as-is", radius=46)
    json.dump({k: list(v) if isinstance(v, tuple) else v for k, v in b.items()}, open("brand.json", "w"), indent=1)
    json.dump(pal, open("palette.json", "w"), indent=1)
    sys.exit("brand.json drafted with measured colours. Now look at the screenshots and fill in font_head, "
             "font_body, text_style, motion, decor (and fix any colour), then run again. See SKILL.md Step 2.")
bj = json.load(open("brand.json"))
missing = [k for k in ("font_head", "text_style", "motion") if not bj.get(k)]
if missing: sys.exit(f"brand.json still needs: {missing}")
set_brand(bj)
BG = make_bg()
landscape = shots[0].width > shots[0].height
PH = PhoneSpec(landscape=landscape)
SCREENS = [PH.screen_from(s) for s in shots]
icon = Image.open(ICON).convert("RGBA").resize((400, 400), Image.LANCZOS); icon.putalpha(rounded_mask(icon.size, 90))  # app icons are always rounded squares
PCY = 930 if landscape else 1150          # portrait phones sit lower, under the headline
PS = 1.0 if landscape else 0.8            # and a bit smaller
sub_len = (T_TRUST-T_PROOF)/len(PROOF)
HOOK_BG = gradient(tuple(int(c*.35+40) for c in BRAND["dark"]), tuple(int(c*.2+20) for c in BRAND["dark"]))   # muted "problem" mood, brand-tinted
def white(s, size=104): return fancy(s, size, fill=(255, 255, 255), fill2=(225, 230, 240), outline=(20, 24, 40))

def dull_feed(t):
    im = Image.new("RGBA", (PH.sw, PH.sh), (34, 36, 44, 255)); d = ImageDraw.Draw(im); off = (t*260) % 300
    for r in range(3 if landscape else 6):
        for c in range(-1, 5):
            x = c*300-off+(r % 2)*150; y = 18+r*145
            d.rounded_rectangle([x, y, x+270, y+125], 16, fill=(78, 80, 92, 255))
            d.polygon([(x+117, y+40), (x+117, y+84), (x+159, y+62)], fill=(160, 162, 175, 255))
    return im

def proof_screen(i, t):
    """REPLACE with real animation of screenshot i (cutouts popping, tracing, taps, counters...)."""
    sc = SCREENS[i].copy()
    z = 1+.08*ease(t/sub_len)          # gentle push-in placeholder
    w, h = sc.size; cw, ch = int(w/z), int(h/z)
    return sc.crop(((w-cw)//2, (h-ch)//2, (w-cw)//2+cw, (h-ch)//2+ch)).resize((w, h), Image.BICUBIC)

def frame(t):
    if t < T_REVEAL: fr = HOOK_BG.copy()
    else:
        fr = BG(t)
        if t < T_REVEAL+.35: fr = Image.blend(HOOK_BG, fr, (t-T_REVEAL)/.35)
    # headlines
    if t < T_REVEAL:
        put(fr, white(HOOK[0]), W/2, 260, popS(t, .1)); put(fr, white(HOOK[1], 130), W/2, 390, popS(t, .35))
        put(fr, fancy(HOOK[2], 58, sub=True, fill=(255, 140, 140), outline=(10, 10, 20)), W/2, 1380 if landscape else 530, popS(t, 1.8))
    elif t < T_PROOF:
        put(fr, fancy(REVEAL[0], 104), W/2, 250, popS(t, T_REVEAL+.15)); put(fr, fancy(REVEAL[1], 140), W/2, 385, popS(t, T_REVEAL+.4))
    elif t < T_TRUST:
        i = min(len(PROOF)-1, int((t-T_PROOF)/sub_len)); ts = T_PROOF+i*sub_len
        put(fr, fancy(PROOF[i], 130), W/2, 300, popS(t, ts)); put(fr, fancy("with "+APP, 62, sub=True), W/2, 430, popS(t, T_PROOF+.1))
    elif t < T_CTA:
        q = clamp((t-T_TRUST-.3)/.6); n = TRUST[0]
        txt = f"{max(1, int(n*ease(q)))}{TRUST[1]}" if q < 1 else f"{n}{TRUST[1]}"
        put(fr, fancy(txt, 170), W/2, 430, popS(t, T_TRUST+.3)); put(fr, fancy(TRUST[2], 70, sub=True), W/2, 580, popS(t, T_TRUST+.9))
        for k in range(5):
            t0 = T_TRUST+1.1+.13*k; put(fr, sparkle(150), 540+(k-2)*168, 760, popS(t, t0, .45), rot=(1-clamp((t-t0)/.45))*-180)
    # phone
    if t < T_TRUST+.6:
        if t < T_REVEAL: scr = dull_feed(t)
        elif t < T_PROOF:
            p = clamp((t-T_REVEAL)/.4); m = Image.new("L", (PH.sw, PH.sh)); r = p*1300
            ImageDraw.Draw(m).ellipse([PH.sw/2-r, PH.sh/2-r, PH.sw/2+r, PH.sh/2+r], fill=255)
            scr = Image.composite(SCREENS[0], dull_feed(t), m)
        else:
            i = min(len(PROOF)-1, int((t-T_PROOF)/sub_len)); scr = proof_screen(i, t-(T_PROOF+i*sub_len))
        y, a = PCY, 1.0
        if t > T_TRUST: p = ease((t-T_TRUST)/.6); y += 900*p; a = 1-p
        s = (.85+.15*back(t/.6) if t < .6 else 1.0)*PS
        PH.draw(fr, scr, W/2, y, s, rot=1.5*math.sin(t*2) if t > T_REVEAL else 0, alpha=a)
    burst(fr, t, T_REVEAL+.15, W/2, PCY, n=12, dist=560)
    # checklist (landscape phone leaves room below it)
    if landscape and T_PROOF <= t < T_TRUST+.6:
        for i in range(len(CHECK)):
            ts = T_PROOF+i*sub_len
            if t < ts: continue
            c = chip(CHECK[i], clamp((t-ts-sub_len*.8)/.35)); p = back((t-ts)/.45)
            put(fr, c, 30+c.width/2-(1-p)*800, 1330+i*118, alpha=1 if t < T_TRUST else 1-clamp((t-T_TRUST)/.4))
    # CTA
    if t >= T_CTA:
        te = t-T_CTA
        put(fr, fancy(APP, 120), W/2, 300, popS(te, 0))
        put(fr, icon, W/2, 690+12*math.sin(t*3), popS(te, .2, .5), rot=3*math.sin(t*2))
        put(fr, fancy(CTA[0], 132), W/2, 1030, popS(te, .55)); put(fr, fancy(CTA[1], 66, sub=True), W/2, 1155, popS(te, .8))
        put(fr, fancy(CTA[2], 56, sub=True, fill=tuple(BRAND["accent"])), W/2, 1245, popS(te, 1.0))
        burst(fr, te, .5, W/2, 690, n=12, dist=380, dur=.8)
    return fr

CUTS = [0, T_REVEAL, T_PROOF] + [T_PROOF+i*sub_len for i in range(1, len(PROOF))] + [T_TRUST, T_CTA, T_END]
EVENTS = {"total": T_END, "band_start": T_REVEAL, "hook": "clock", "mood": "happy",
          "pop": [.1, .35, 1.8, T_REVEAL+.15, T_REVEAL+.4, T_PROOF+.1] + [T_PROOF+i*sub_len for i in range(len(PROOF))] + [T_TRUST+.3, T_TRUST+.9, T_CTA, T_CTA+.2, T_CTA+.55],
          "check": [T_PROOF+i*sub_len+sub_len*.8 for i in range(len(CHECK))], "ding": [T_CTA+.55], "whoosh": [T_REVEAL, T_TRUST]}

if __name__ == "__main__":
    json.dump(EVENTS, open("events.json", "w"))
    if sys.argv[1] == "kit":
        import zipfile
        name = f"{APP} Brand Kit.zip"; kitbrand = dict(bj); fonts = {}
        for k, wk in (("font_head", "head_weight"), ("font_body", "body_weight")):
            fam = BRAND.get(k)
            if not fam: continue
            p = load_font(fam, BRAND[wk]); fonts[p] = "fonts/"+os.path.basename(p)
            if os.path.isfile(fam): kitbrand[k] = fonts[p]     # the person's own font file travels with the kit
        with zipfile.ZipFile(name, "w") as z:
            z.writestr("brand.json", json.dumps(kitbrand, indent=1))
            for f in ["palette.json", "brand_card.jpg"]:
                if os.path.exists(f): z.write(f)
            z.write(ICON, "logo"+os.path.splitext(ICON)[1])
            for p, arc in fonts.items(): z.write(p, arc)
            z.writestr("README.txt", f"{APP} brand kit for the App Ad Video Creator skill.\nUpload this zip in a new chat to reuse the same fonts, colours and style.\n")
        print(name)
    elif sys.argv[1] == "brand":
        print(brand_card("brand_card.jpg", json.load(open("palette.json")) if os.path.exists("palette.json") else None, APP))
    elif sys.argv[1] == "preview":
        print(preview(frame, [1.5, T_REVEAL+.8, T_PROOF+1.5, T_PROOF+sub_len+1.5, T_TRUST+2, T_CTA+2]))
    else:
        render_segments(frame, CUTS); join("segments", "ad_noaudio.mp4"); print("ad_noaudio.mp4")
