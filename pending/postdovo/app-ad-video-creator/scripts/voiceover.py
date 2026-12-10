"""Generate a voiceover with Kokoro (open-source TTS, runs locally).

Step 1 - lines -> one WAV per line + durations:
    python3 voiceover.py lines script.json [--voice af_heart] [--speed 1.05]
    script.json: [{"id": "hook", "text": "Worried about screen time?"}, ...]
    -> vo/<id>.wav and vo/durations.json  (use the durations to time your scenes)

Step 2 - place the lines on the timeline -> one track:
    python3 voiceover.py place timing.json total_seconds
    timing.json: {"hook": 0.25, "twist": 4.3, ...}   (start time of each line, seconds)
    -> vo/vo.wav

Good voices: af_heart (warm female, default), af_bella (bright female), am_michael (calm male),
am_fenrir (energetic male), bf_emma (British female). Use speed 1.0-1.1.
Model files (~350 MB) are downloaded from GitHub on first use into ~/.kokoro.
"""
import json, os, sys, urllib.request
import numpy as np

KDIR = os.path.expanduser("~/.kokoro")
URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"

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

def download(url, dest):
    """Fetch url (https) into dest; the file only appears under its final name once it is complete."""
    tmp = dest + ".part"
    with https_open(url, 120) as r, open(tmp, "wb") as fh:
        while True:
            chunk = r.read(1 << 20)
            if not chunk: break
            fh.write(chunk)
    os.replace(tmp, dest)

def ensure():
    try:
        import kokoro_onnx, soundfile  # noqa
    except ImportError:
        sys.exit("Missing Python packages. Install them once, then run this again:\n"
                 "    python3 -m pip install kokoro-onnx soundfile\n"
                 "(add --break-system-packages if pip refuses to install into a system Python)")
    os.makedirs(KDIR, exist_ok=True)
    for f in ["kokoro-v1.0.onnx", "voices-v1.0.bin"]:
        p = f"{KDIR}/{f}"
        if not os.path.exists(p) or os.path.getsize(p) < 1_000_000:
            print(f"downloading {f} ...", flush=True)
            download(URL + f, p)

def lines(script, voice="af_heart", speed=1.05):
    ensure()
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(f"{KDIR}/kokoro-v1.0.onnx", f"{KDIR}/voices-v1.0.bin")
    os.makedirs("vo", exist_ok=True); dur = {}
    for item in json.load(open(script)):
        s, sr = k.create(item["text"], voice=voice, speed=speed, lang="en-us")
        sf.write(f"vo/{item['id']}.wav", s, sr); dur[item["id"]] = round(len(s)/sr, 2)
    json.dump(dur, open("vo/durations.json", "w"), indent=1); print(json.dumps(dur))

def place(timing, total):
    import soundfile as sf
    total = float(total); tm = json.load(open(timing)); sr = 24000
    out = np.zeros(int(total*sr))
    for k, t in tm.items():
        s, sr2 = sf.read(f"vo/{k}.wav"); i = int(t*sr); j = min(len(out), i+len(s))
        out[i:j] += s[:j-i]
        print(f"{k}: {t:.2f} -> {t+len(s)/sr:.2f}s")
    sf.write("vo/vo.wav", out, sr)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "lines":
        voice = a[a.index("--voice")+1] if "--voice" in a else "af_heart"
        speed = float(a[a.index("--speed")+1]) if "--speed" in a else 1.05
        lines(a[1], voice, speed)
    elif a[0] == "place": place(a[1], a[2])
