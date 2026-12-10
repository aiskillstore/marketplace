"""Compose a simple royalty-free backing track + sound effects, synced to your animation.

    python3 music.py events.json music.wav

events.json:
{
  "total": 24.8,                 # video length (s)
  "mood": "happy",               # happy | energetic | calm | epic
  "band_start": 4.0,             # when the full beat starts (e.g. the "reveal"); before it a soft hook pad plays
  "hook": "clock",               # "clock" (ticking), "pad" or "none" for the part before band_start
  "pop":   [0.1, 0.35, ...],     # pop sounds (elements appearing)
  "check": [10.1, ...],          # chime (checklist ticks, correct answers)
  "ding":  [12.75, 21.15],       # bell (big reveal, CTA)
  "whoosh":[4.0, 17.0],          # whoosh (transitions)
  "hit":   []                    # punchy hit (games: shots, impacts)
}
Use a real music file instead when the person gives one: skip this script and mix that file.
"""
import json, sys, wave
import numpy as np

SR = 44100
ev = json.load(open(sys.argv[1])); outp = sys.argv[2]
TOTAL = ev["total"]; mood = ev.get("mood", "happy"); BS = ev.get("band_start", 0.0)
N = int((TOTAL+.6)*SR); out = np.zeros(N); rng = np.random.default_rng(3)
def hz(n): return 440*2**((n-69)/12)
def add(sig, t):
    i = int(t*SR)
    if 0 <= i < N: j = min(N, i+len(sig)); out[i:j] += sig[:j-i]
def T(d): return np.arange(int(d*SR))/SR
def pluck(f, d=.3, v=.07):
    t = T(d); return v*sum((1/k**1.3)*np.sin(2*np.pi*f*k*t)*np.exp(-t*(6+4*k)) for k in range(1, 7))*np.minimum(1, t*400)
def lead(f, d=.3, v=.22):
    t = T(d); return v*(np.sin(2*np.pi*f*t)*np.exp(-t*9)+.35*np.sin(2*np.pi*4*f*t)*np.exp(-t*30))*np.minimum(1, t*600)
def bass(f, d, v=.28):
    t = T(d); return v*(np.sin(2*np.pi*f*t)+.25*np.sin(4*np.pi*f*t))*np.exp(-t*2.5)*np.minimum(1, t*300)
def kick(v=.5):
    t = T(.25); f = 50+90*np.exp(-t*30); return v*np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*14)
def noise(d): return np.diff(np.concatenate([[0], rng.standard_normal(int(d*SR))]))
def clap(v=.16): t = T(.15); return v*noise(.15)*np.exp(-t*30)
def shaker(v=.04): t = T(.06); return v*noise(.06)*np.exp(-t*60)
def pop(v=.22): t = T(.09); f = 500+900*t/.09; return v*np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*30)
def ding(v=.25): t = T(1.2); return v*(np.sin(2*np.pi*1568*t)+.5*np.sin(2*np.pi*2352*t)+.3*np.sin(2*np.pi*3136*t))*np.exp(-t*4)
def chime(v=.2): t = T(.35); return v*(np.sin(2*np.pi*1046*t)*np.exp(-t*12)*(t < .1)+np.sin(2*np.pi*1568*t)*np.exp(-t*8)*(t >= .08))
def hit(v=.45): t = T(.3); return v*(noise(.3)*np.exp(-t*25)*.6+np.sin(2*np.pi*np.cumsum(60+200*np.exp(-t*40))/SR)*np.exp(-t*10))
def whoosh(v=.25):
    n = noise(.45); o = np.zeros_like(n); a = 0; k = np.linspace(.02, .3, len(n))
    for i in range(len(n)): a += k[i]*(n[i]-a); o[i] = a
    return v*o*np.sin(np.pi*T(.45)/.45)**2*3

STY = {"happy": (124, [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], [36, 31, 33, 29]),
       "energetic": (140, [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], [33, 29, 36, 31]),
       "calm": (96, [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], [36, 33, 29, 31]),
       "epic": (110, [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], [33, 29, 36, 31])}
bpm, chords, roots = STY.get(mood, STY["happy"]); beat = 60/bpm; bar = 4*beat
for b in range(int((TOTAL-BS)/bar)+1):
    t0 = BS+b*bar; c = b % 4
    for k in range(4):
        tb = t0+k*beat
        if mood != "calm" and (k in (0, 2) or mood in ("energetic", "epic")): add(kick(), tb)
        if mood != "calm" and k in (1, 3): add(clap(), tb)
        add(bass(hz(roots[c]+(12 if k % 2 else 0)), beat*.95), tb)
        for e in range(2 if mood != "energetic" else 4): add(shaker(), tb+e*beat/(2 if mood != "energetic" else 4))
        for j, n in enumerate(chords[c]): add(pluck(hz(n)), tb+beat/2+j*.012)
    if b >= 1:
        mel = [chords[c][i % len(chords[c])]+12 for i in (0, 1, 2, 1, 0, 2, 1, 2)]
        for k, n in enumerate(mel):
            if b % 2 and k % 4 == 3: continue
            add(lead(hz(n)), t0+k*beat/2)
hook = ev.get("hook", "pad")
if BS > 0 and hook != "none":
    t = T(BS)
    add(sum(np.sin(2*np.pi*hz(n)*t) for n in (45, 52, 57, 60))*.05*np.minimum(1, t/.8)*np.minimum(1, (BS-t)/.2), 0)
    if hook == "clock":
        for i in range(int(BS/.5)):
            tt = T(.03); add(.18*np.sin(2*np.pi*(2400 if i % 2 else 1800)*tt)*np.exp(-tt*200), i*.5)
for name, fn in [("pop", pop), ("check", chime), ("ding", ding), ("hit", hit)]:
    for x in ev.get(name, []): add(fn(), x)
for x in ev.get("whoosh", []): add(whoosh(), x-.2)
end = int(TOTAL*SR); fade = int(1.5*SR)
out[end-fade:end] *= np.linspace(1, 0, fade); out = out[:end]; out /= np.abs(out).max()*1.1
with wave.open(outp, "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.stack([out, out], 1)*32767).astype(np.int16).tobytes())
print("music ok", TOTAL)
