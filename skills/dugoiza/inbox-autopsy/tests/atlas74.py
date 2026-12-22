from datetime import datetime, timedelta, timezone
from pathlib import Path
import argparse
import json
import sys
from PIL import Image
import tempfile
import zipfile
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.stratigraphy import build_stratigraphy
from scripts.render_dossier import assemble_studio, studio_payload

out = ROOT / "output/v7/atlas74"
out.mkdir(exist_ok=True, parents=True)
parser = argparse.ArgumentParser()
parser.add_argument("--before", action="store_true")
args = parser.parse_args() if __name__=="__main__" else parser.parse_args([])
label = "before" if args.before else "after"


def create(path,reference=None):
    records, links = [], {}
    for year in range(2015, 2027):
        total = 5000 if year==2024 else 140
        for i in range(total):
            date=datetime(year,1,1,tzinfo=timezone.utc)+timedelta(seconds=int(360*86400*i/total))
            key=f"{len(records)+1:016x}"
            if i%41==2 or i%47==5:
                links[key]=[("money" if i%41==2 else "knowledge","case")]
            body="Обсудили эскизы павильона. Просьба прислать материалы до пятницы."
            records.append(dict(msg_key=key,date_utc=date.isoformat(),year=year,timestamp=int(date.timestamp()),
                local_hour=12,thread_id=key,is_from_me=False,rfc_msg_id=f"<{key}@example.org>",
                mail_class="bulk_noise" if i%5<2 else "personal",injection_flags=[],from_name="Мастерская",
                from_email="studio@example.org",subject=f"Павильон {year} №{i:04d}",snippet=body,
                clean_body=body,gmail_link=""))
    obj=studio_payload(dict(stratigraphy=build_stratigraphy(records,links,{"source":"synthetic"}),findings=[]))
    root=ROOT/"templates"
    if args.before or reference:
        with zipfile.ZipFile(reference or ROOT/"output/v7/inbox-autopsy-v7.3.zip") as release:
            release.extractall(path.parent)
        root=path.parent/"inbox-autopsy/templates"
    html=assemble_studio((root/"dossier_template.html").read_text("utf8"),root)
    path.write_text(html.replace("__READER_DATA__","").replace("__AUTOPSY_JSON_PAYLOAD__",json.dumps(obj)),encoding="utf8")


def vein_run(path):
    with Image.open(path) as image:
        tracks=[]
        for x in range(229,575):
            ys=[]
            for y in range(472,680):
                r,g,b=image.getpixel((x,y))[:3]
                if g>max(r,b)+12:
                    ys.append(y)
            for track in tracks:
                if not ys:
                    break
                if track[-1][0]<x-1:
                    continue
                best=min(ys,key=lambda y:abs(track[-1][1]-y))
                if abs(track[-1][1]-best)<=2:
                    track.append((x,best))
                    ys.remove(best)
            tracks.extend([[(x,y)] for y in ys])
    return max(map(len,tracks),default=0)


def check(browser,path,w,h):
    page=browser.new_page(viewport={"width":w,"height":h},offline=True)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)[:150]))
    page.on("console",lambda m:errors.append(m.text[:200]) if m.type=="error" else None)
    page.add_init_script("""{
      window.tips=[];
      const f=CanvasRenderingContext2D.prototype.rotate;
      CanvasRenderingContext2D.prototype.rotate=function(a){
        if(this.canvas.id==='light'&&Math.abs(a-Math.PI/4)<1e-4){
          const m=this.getTransform(),k=this.canvas.clientWidth/this.canvas.width;
          tips.push([Math.round(performance.now()),m.e*k,m.f*k]);
        }
        return f.call(this,a);
      };
    }""")
    page.goto(path.resolve().as_uri())
    page.wait_for_timeout(1200)
    if errors: raise AssertionError(errors)
    page.wait_for_selector("#crystal[data-engine=webgl2]",timeout=25000)
    page.locator("#search").fill("2024 №2480")
    page.locator("#search").press("Enter")
    expect(page.locator("#headline")).to_contain_text("2480")
    page.mouse.move(w-1,3)
    page.wait_for_timeout(1050)
    page.screenshot(path=out/f"{label}-{w}.png")
    run=vein_run(out/f"{label}-{w}.png") if w==1440 else None
    peaks=[]
    settled=[]
    for index in range(2481,2487):
        start=page.evaluate("()=>tips.at(-1)[2]")
        page.evaluate("tips.length=0")
        page.keyboard.press("ArrowUp")
        page.wait_for_timeout(660)
        expect(page.locator("#headline")).to_contain_text(str(index))
        trace=page.evaluate("tips")
        peaks.append(round(max(abs(start-r[2]) for r in trace),2))
        settled.append(round(abs(start-trace[-1][2]),2))
    statuses=[]
    for scale in (1,2,0):
        page.evaluate("tips.length=0")
        page.locator("#zoom button").nth(scale).click()
        page.wait_for_timeout(950)
        expect(page.locator("#headline")).to_contain_text("2486")
        trace=page.evaluate("tips")
        travel=[abs(a[1]-b[1])+abs(a[2]-b[2]) for a,b in zip(trace,trace[1:])]
        distance=abs(trace[0][1]-trace[-1][1])+abs(trace[0][2]-trace[-1][2])
        statuses.append(dict(frames=len(trace),jump=round(max(travel),2),excess=round(sum(travel)-distance,2)))
        if scale==1:page.screenshot(path=out/f"{label}-month-{w}.png")
    if not args.before:
        expect(page.locator("#excerpt")).to_be_visible()
        expect(page.locator("#excerpt")).to_contain_text("пятниц")
        assert min(peaks)>3,peaks
        assert settled[0]>8,settled
        assert run is None or run>=340,run
        assert statuses[-1]["excess"]<50,statuses
    assert not errors,errors
    page.close()
    return dict(width=w,neighbours=peaks,settled=settled,colourRun=run,zoom=statuses)


if __name__=="__main__":
    with tempfile.TemporaryDirectory() as directory,sync_playwright() as pw:
        sample=Path(directory)/"atlas.html"
        create(sample)
        browser=pw.chromium.launch(channel="msedge")
        rows=[]
        for w,h in [(1440,900),(390,844)]:
            rows.append(check(browser,sample,w,h))
            print(rows[-1],flush=True)
        browser.close()
        (out/(label+".json")).write_text(json.dumps(rows,indent=2),encoding="utf8")
