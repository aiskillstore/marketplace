"""Acceptance run against the generated offline demo, through Microsoft Edge."""
import argparse
import base64
import hashlib
import json
import re
import subprocess
import tempfile
import time
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/v7/acceptance"
DEFAULT_REPORT = ROOT / "output/v7/demo/inbox-autopsy-report.html"
INVOCATION = "python -X utf8 tests/v7_acceptance.py"


class Film:
    """Capture compositor frames, retaining the time spent reading between actions."""

    def __init__(self, page, temp):
        self.frames = []
        self.temp = Path(temp)
        self.session = page.context.new_cdp_session(page)
        self.session.on("Page.screencastFrame", self.frame)
        self.session.send("Page.startScreencast", {"format": "jpeg", "quality": 92})

    def frame(self, event):
        if not self.temp.exists():
            return
        path = self.temp / f"frame-{len(self.frames):05d}.jpg"
        path.write_bytes(base64.b64decode(event["data"]))
        self.frames.append((path.name, event["metadata"]["timestamp"]))
        self.session.send("Page.screencastFrameAck", {"sessionId": event["sessionId"]})

    def finish(self):
        self.session.send("Page.stopScreencast")
        self.session.detach()
        assert len(self.frames) > 10
        lines = []
        for (name, start), (_, end) in zip(self.frames, self.frames[1:] + [("", time.time())]):
            lines.extend([f"file '{name}'", f"duration {max(0.001, end-start):.3f}"])
        lines.append(f"file '{self.frames[-1][0]}'")
        manifest = self.temp / "frames.txt"
        manifest.write_text("\n".join(lines), encoding="ascii")
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat",
                        "-i", str(manifest), "-vf", "fps=25", "-c:v", "libx264", "-crf", "18",
                        "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                        str(OUT/"demo.mp4")], check=True)


def graph_point(page):
    """Locate a visible sheet through its public hover affordance."""
    return page.locator("#light").evaluate("""s => {
      const r = s.getBoundingClientRect(), tip = document.querySelector('#peek');
      let fallback;
      for (const xf of [.42,.34,.49,.25,.57,.65]) {
        const x=Math.round(r.left+r.width*xf);
        for (let y=Math.ceil(r.top+8); y<r.bottom; y+=2) {
          if(document.elementFromPoint(x,y)!==s) continue;
          s.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:y,pointerType:'mouse',isPrimary:true}));
          if(tip.hidden||!tip.textContent.includes('2024')) continue;
          if(/Японию|LoRa|Безумная идея|Три принципа/i.test(tip.textContent)) return [x,y];
          fallback??=[x,y];
        }
      }
      if(fallback) return fallback;
      throw Error('No exposed sheet with a hover label');
    }""")


def exercise(browser, width, height, report, movie, rows, adversarial):
    context = browser.new_context(viewport={"width":width,"height":height}, locale="ru-RU",
                                  offline=True, has_touch=width<500)
    errors, network = [], []
    context.on("request", lambda r: network.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    def attach(page):
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
        page.on("websocket", lambda socket: network.append(socket.url))
    context.on("page", attach)
    p = context.new_page()
    p.set_default_timeout(12000)
    loc = p.locator
    film = None
    def pause(ms):
        p.wait_for_timeout(ms if film else 180)
    def log(case, action):
        print(f"{width}x{height} | {case} | {action}", flush=True)
        record = dict(id=f"{width}-{case}", criterion=case, surface=f"Edge {width}×{height} file://",
                      invocation=action, verdict="FAIL", artifactRefs=[])
        rows.append(record)
    def passed(case, details=""):
        path = OUT/f"{width}-{case}.png"
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        p.screenshot(path=str(path))
        assert path.stat().st_size
        rows[-1].update(verdict="PASS", artifactRefs=[path.name], details=details)
    def close():
        p.keyboard.press("Escape")
        expect(loc("#drawer")).to_be_hidden()
    try:
        with tempfile.TemporaryDirectory(prefix="inbox-v7-film-") as temp:
            log("start", f"goto({report.as_uri()}); wait for #headline, #crystal")
            p.goto(report.as_uri())
            expect(loc("#headline")).to_have_text(re.compile(r".+"))
            expect(loc("#crystal")).to_have_attribute("data-engine", re.compile("webgl2|canvas2d"))
            if movie:
                expect(loc("#crystal")).to_have_attribute("data-engine", "webgl2")
                expect(loc("#crystal")).to_have_attribute("data-material", "ready")
            p.evaluate("document.fonts.ready")
            p.wait_for_timeout(700)
            if movie:
                film = Film(p,temp)
            pause(2400)
            passed("start", loc("#headline").inner_text())
            log("proof", "click #all-links; read original quote and linked Krypton quote + reason")
            expect(loc("#all-links")).to_contain_text("Почему связаны")
            loc("#all-links").click()
            expect(loc("#drawer blockquote").first).to_contain_text("семинар")
            related = loc("#drawer .dr-row").filter(has_text="Krypton")
            expect(related.locator(".dr-compare")).to_contain_text("Игорь")
            expect(related.locator(".dr-reason")).to_contain_text("семинар")
            reason = related.locator(".dr-reason").inner_text()
            assert related.inner_text().count(reason) == 1
            pause(2400)
            related.scroll_into_view_if_needed()
            pause(1600)
            passed("proof", related.inner_text())
            close()
            log("year", "click #timeline button 2024; inspect group title/date")
            loc("#timeline button").filter(has_text="2024").click()
            expect(loc("#headline")).to_have_text(re.compile(r"\d+ пис"))
            expect(loc("#when")).to_contain_text("2024")
            pause(1900)
            passed("year", loc("#headline").inner_text())
            log("graph", "hover exposed #light sheet; mouse.click its coordinates; compare selection")
            expect(loc("#light")).to_have_attribute("aria-busy","false")
            loc("#fold").click()
            expect(loc("#story")).to_be_hidden()
            expect(loc("#light")).to_have_attribute("aria-busy","false")
            p.mouse.move(1,1)
            point = graph_point(p)
            p.mouse.move(*point)
            expect(loc("#peek")).to_be_visible()
            hover = loc("#peek").inner_text()
            pause(900)
            p.mouse.click(*point)
            expect(loc("#headline")).not_to_have_text(re.compile(r"^\d+ пис"))
            expect(loc("#story")).to_be_visible()
            expect(loc("#when")).to_contain_text("2024")
            pause(1400)
            passed("graph", f"{point} {hover} -> {loc('#headline').inner_text()}")
            log("search", "click #search; type Krypton; choose Krypton Lab result")
            loc("#search").click()
            loc("#search").press_sequentially("Krypton", delay=135 if film else 20)
            result = loc("#drawer .dr-checkrow button").filter(has_text="(Krypton Lab)").first
            expect(result).to_be_visible()
            pause(1600)
            passed("search", result.inner_text())
            result.click()
            expect(loc("#drawer")).to_be_hidden()
            pause(1600)
            log("letter", "click #read on selected search result; inspect subject and original text")
            loc("#read").click()
            expect(loc("#drawer-title")).to_contain_text("Krypton Lab")
            expect(loc("#drawer blockquote").first).to_contain_text(re.compile(".+"))
            pause(2300)
            passed("letter",loc("#drawer-title").inner_text())
            if film:
                film.finish()
                rows[-1]["artifactRefs"].append("demo.mp4")
                film = None
            close()
        log("filter", "click Finance filter, inspect selected filter and finance matches")
        finance=loc('#filters button[data-vein="money"]')
        finance.click()
        expect(finance).to_have_attribute("aria-pressed","true")
        expect(loc("#eyebrow")).to_contain_text("Финансы")
        passed("filter",loc("#headline").inner_text())
        loc("#filters button").first.click()
        log("group", "open #edit-rocks, create group with term Krypton, apply and select new filter")
        loc("#edit-rocks").click()
        p.get_by_label("Группа",exact=True).select_option("")
        p.get_by_label("Название",exact=True).fill("Krypton QA")
        p.get_by_label("Любое из слов",exact=False).fill("Krypton")
        p.get_by_role("button",name="Применить",exact=True).click()
        close()
        custom=loc("#filters button").filter(has_text="Krypton QA")
        custom.click()
        expect(custom).to_have_attribute("aria-pressed","true")
        expect(loc("#eyebrow")).to_contain_text("Krypton QA")
        passed("group",loc("#headline").inner_text())
        log("languages","click #archive, select English then Russian in #studio-language")
        loc("#archive").click()
        loc("#studio-language").select_option("en")
        try:
            expect(loc("h1")).to_have_text("Knowledge archaeology")
            passed("languages",loc("h1").inner_text())
        except AssertionError as error:
            capture = OUT/f"{width}-language-error.png"
            p.screenshot(path=str(capture))
            rows[-1].update(details=str(error),artifactRefs=[capture.name])
        loc("#studio-language").select_option("ru")
        expect(loc("h1")).to_have_text("Археология знаний")
        close()
        log("empty","Ctrl+K, enter qqq-no-match-77, check explicit empty result, Escape")
        p.keyboard.press("Control+k")
        expect(loc("#search")).to_be_focused()
        loc("#search").fill("qqq-no-match-77")
        expect(loc("#drawer")).to_contain_text("Совпадений нет")
        passed("empty")
        close()
        log("privacy","click #privacy; check masked title and private group removal")
        loc("#privacy").click()
        expect(loc("#privacy")).to_have_attribute("aria-pressed","true")
        expect(loc("#task")).to_be_hidden()
        expect(loc("#headline")).to_contain_text("Письмо №")
        expect(custom).to_have_count(0)
        passed("privacy",loc("#headline").inner_text())
        log("export","click #archive > Сохранить обезличенную копию; reopen saved file offline")
        loc("#archive").click()
        with p.expect_download() as download:
            p.get_by_text("Сохранить обезличенную копию",exact=True).click()
        anonymous=OUT/f"anonymous-{width}.html"
        download.value.save_as(anonymous)
        original=json.loads(loc("#autopsy-payload").text_content())["stratigraphy"]
        p.goto(anonymous.as_uri())
        expect(loc("#archive")).to_contain_text("Обезличено")
        expect(loc("#privacy")).to_be_hidden()
        payload=json.loads(loc("#autopsy-payload").text_content())
        assert payload["anonymous"] and "letters" not in payload["stratigraphy"]
        assert len(payload["stratigraphy"]["index"])==len(original["index"])
        content=anonymous.read_text("utf8")
        assert 'id="ia-mail-' not in content and 'id="ia-enru-model"' not in content
        assert all(marker not in content for marker in ["Krypton QA","Krypton Lab","Елена Романова",
                                                        original["letters"][0][1]])
        passed("export",anonymous.name)
        rows[-1]["artifactRefs"].append(anonymous.name)
        log("offline","inspect Edge request, websocket, console.error and pageerror events for both files")
        runtime=OUT/f"{width}-runtime.json"
        runtime.write_text(json.dumps(dict(network=network,errors=errors),ensure_ascii=False,indent=2),"utf8")
        rows[-1]["artifactRefs"].append(runtime.name)
        assert not errors and not network,(errors,network)
        rows[-1]["verdict"]="PASS"
        for case,kind,expected in [("empty","unmatched query","Visible empty state"),
                                   ("privacy","custom group data disclosure","Private group hidden"),
                                   ("export","reopen after anonymization","Personal subjects, group and senders removed"),
                                   ("offline","external dependency","No network request, WebSocket or browser error")]:
            row=next(r for r in rows if r["id"]==f"{width}-{case}")
            adversarial.append(dict(id=row["id"],criterion=case,adversarialClass=kind,
                                    expectedBehavior=expected,verdict="PASS",artifactRefs=row["artifactRefs"]))
    except Exception as e:
        failure=OUT/f"{width}-failure.png"
        p.screenshot(path=str(failure))
        rows[-1].update(verdict="FAIL",artifactRefs=[failure.name],details=str(e)+"; browser errors="+repr(errors))
        raise
    finally:
        context.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report",type=Path,default=DEFAULT_REPORT)
    parser.add_argument("--no-video",action="store_true")
    parser.add_argument("--width",type=int,choices=[390,1440],action="append")
    args=parser.parse_args()
    report=args.report.resolve()
    OUT.mkdir(parents=True,exist_ok=True)
    rows,adversarial,failures=[],[],[]
    digest = hashlib.sha256(report.read_bytes()).hexdigest()
    version=None
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="msedge",timeout=30000)
        version=browser.version
        for width in args.width or [1440,390]:
            try:
                exercise(browser,width,900 if width==1440 else 844,report,
                         width==1440 and not args.no_video, rows, adversarial)
            except Exception as e:
                print(repr(e),flush=True)
                failures.append(str(e))
        browser.close()
    refs=sorted({name for row in rows for name in row["artifactRefs"]})
    assert digest==hashlib.sha256(report.read_bytes()).hexdigest(), "Report changed during acceptance. Rerun."
    data=dict(engine=f"Microsoft Edge {version}",invocation=INVOCATION,reportSha256=digest,
              surfaceEvidence=rows,adversarialCases=adversarial,artifactRefs=[
                  dict(id=n,kind=Path(n).suffix[1:],description=n,path=str(OUT/n)) for n in refs])
    (OUT/"checks.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),"utf8")
    (OUT/"v7-manual-qa.md").write_text("# manualQa\n\n```json\n"+json.dumps(data,ensure_ascii=False,indent=2)+"\n```\n","utf8")
    if failures or any(row["verdict"]!="PASS" for row in rows):
        raise SystemExit(1)


if __name__=="__main__":
    main()

