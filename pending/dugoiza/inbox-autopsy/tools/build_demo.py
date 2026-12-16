import json
import shutil
import subprocess
import sys
import tempfile
from hashlib import sha256
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.personalization import personalize
from scripts.reader_payload import reader_payload
from scripts.render_dossier import assemble_studio, studio_payload

WEB = ROOT / "tools/showcase"
OUT = ROOT / "output/launch/site"
HOME = "https://dugoiza.github.io/inbox-autopsy/"
REPO = "https://github.com/Dugoiza/inbox-autopsy"
FIXTURE = ROOT / "fixtures/demo_founder_500.mbox"
DIGEST = "a780fa8271636dd39b17159de18ed24e5c06a7215f8b2c477d3275f278644642"
STORY = {"5a97e2e8ac439b46", "637c18d14a835ed9"}
FILES = {".nojekyll", "index.html", "ru/index.html", "atlas.png", "LICENSE.txt"}


def compact_templates(root):
    source = ROOT / "templates"
    for folder in ("engine", "studio", "shaders", "fonts"):
        shutil.copytree(source / folder, root / folder)
    materials = root / "materials"
    materials.mkdir()
    for name in ("Lamina.png", "Lamina-motion.json", "Rock051_Preview.webp"):
        shutil.copyfile(source / "materials" / name, materials / name)
    for name in ("Amber", "Malachite", "Aquamarine", "Amethyst", "Obsidian",
                 "Rock051_Color", "Rock051_NormalGL", "Rock051_AmbientOcclusion",
                 "Rock051_Displacement", "Rock051_Roughness"):
        with Image.open(source / "materials" / (name + ".webp")) as bitmap:
            bitmap.resize((1024, 1024), Image.Resampling.LANCZOS).save(
                materials / (name + ".webp"), quality=65, method=4)
    template = (source / "dossier_template.html").read_text(encoding="utf8")
    return assemble_studio(template, root)


def public_data(report, work, lang):
    labels = {"Археология знаний": "Inbox Autopsy", "Почему связаны": "Why these messages connect",
              "Почему письма связаны": "Why these messages connect", "Следующий шаг": "Next step",
              "Письма за период": "Messages in this period", "Перейти к письму": "Go to message",
              "Открыть связанное письмо": "Open related message", "Проверенная связь": "Verified link",
              "Предыдущий период": "Previous period", "Следующий период": "Next period",
              "Связь в демо": "Demo connection",
              "Об архиве и находки": "About the demo archive"} if lang == "en" else {}
    payload = studio_payload(personalize(report, work, enrichment={"profile": {"language": lang, "labels": labels}}))
    archive = payload["stratigraphy"]
    if (archive["coverage"]["source"] != "demo" or len(archive["letters"]) != 568
            or set(payload["reviews"]) != STORY or "database" in payload):
        raise ValueError("Unexpected archive or featured story")
    payload["showcase"] = True
    if lang == "en":
        payload["reviews"]["5a97e2e8ac439b46"]["translatedQuote"] = (
            "Translation · Shall we organize a public seminar on distributed memory "
            "and invite our colleagues from Munich?")
        payload["reviews"]["637c18d14a835ed9"]["translatedQuote"] = (
            "Translation · Igor Belov shared the materials from your 2022 seminar with us. "
            "We’d like to propose a joint R&D contract.")
    for item in payload["findings"]:
        item.pop("agent_prompt", None)
    return payload


def build_page(studio, report, work, lang):
    ru = lang == "ru"
    payload = public_data(report, work, lang)
    title = "Археология знаний · 568 писем" if ru else "Inbox Autopsy · Explore 568 emails"
    description = ("Каждый слой — письмо. Проследите путь от идеи семинара до предложения о контракте. "
                   "Интерактивный пример на вымышленной переписке." if ru else
                   "Every layer is an email. Follow a workshop idea to a contract proposal four years later. "
                   "Explore a fictional inbox without signing in.")
    url = HOME + ("ru/" if ru else "")
    meta = f"""<title>{title}</title>
<meta name="description" content="{description}">
<meta name="referrer" content="no-referrer">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:type" content="website">
<meta property="og:image" content="{HOME}atlas.png">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="ru" href="{HOME}ru/">
<link rel="alternate" hreflang="en" href="{HOME}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%230d1014'/%3E%3Cpath d='M5 14 20 6 35 14 20 22Z M5 20 20 28 35 20 M5 26 20 34 35 26' stroke='%23ffe0a0' stroke-width='2' fill='none'/%3E%3C/svg%3E">"""
    switch = "../" if ru else "ru/"
    header = f"""<a id="switch" href="{switch}" lang="{'en' if ru else 'ru'}" aria-label="{'English' if ru else 'Русский'}">{'EN' if ru else 'RU'}</a>
<button id="try-skill" aria-haspopup="dialog">{'Установить' if ru else 'Get the skill'} <span aria-hidden="true">↗</span></button>"""
    dialog = (WEB / (lang + ".html")).read_text(encoding="utf8").replace("@repo", REPO)
    css = (WEB / "demo.css").read_text(encoding="utf8")
    actions = (WEB / "demo.js").read_text(encoding="utf8")
    html = (studio.replace('<html lang="ru">', f'<html lang="{lang}">')
            .replace('<title>Археология знаний</title>', meta)
            .replace('</head>', f'<style>{css}</style></head>')
            .replace('</header>', header + '</header>')
            .replace('<aside id="drawer"', dialog + '<aside id="drawer"')
            .replace('initStudioLocale();', 'initStudioLocale();\n' + actions)
            .replace('__READER_DATA__', reader_payload(payload, work / "index.sqlite", ROOT / "templates",
                                                      include_translation=False))
            .replace('__AUTOPSY_JSON_PAYLOAD__', json.dumps(payload, ensure_ascii=False,
                      separators=(",", ":")).replace("<", "\\u003c")))
    for forbidden in ('id="ia-worker"', 'id="ia-wasm"', 'id="ia-enru-model"', 'id="ia-ruen-model"', "file://",
                      str(work), ROOT.as_posix(), "C:\\\\Users\\\\", "__READER_DATA__", "__STUDIO__"):
        if forbidden in html:
            raise ValueError("Unexpected content in web demo")
    return html


def main():
    if sha256(FIXTURE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Expected the original synthetic MBOX")
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp) / "synthetic"
        subprocess.run([sys.executable, "-B", "-X", "utf8", "scripts/autopsy.py", "--demo",
                        "--workdir", str(work)], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        report = json.loads((work / "findings.json").read_text(encoding="utf8"))
        studio = compact_templates(Path(temp) / "web")
        (OUT / "ru").mkdir(parents=True, exist_ok=True)
        for lang, target in (("en", OUT / "index.html"), ("ru", OUT / "ru/index.html")):
            html = build_page(studio, report, work, lang)
            target.write_bytes(html.encode("utf8"))
            print(lang, target.stat().st_size, "bytes")
        shutil.copyfile(ROOT / "LICENSE", OUT / "LICENSE.txt")
        shutil.copyfile(ROOT / "docs/atlas.png", OUT / "atlas.png")
        (OUT / ".nojekyll").touch()
        if {p.relative_to(OUT).as_posix() for p in OUT.rglob("*") if p.is_file()} != FILES:
            raise ValueError("Unrecognized files in site output")


if __name__ == "__main__":
    main()
