import argparse
import json
from pathlib import Path
from statistics import mean
import tempfile
from PIL import Image
from playwright.sync_api import sync_playwright, expect
from atlas74 import create, ROOT
import v7_acceptance as video

parser=argparse.ArgumentParser()
parser.add_argument("--before",action="store_true")
parser.add_argument("--film",action="store_true")
parser.add_argument("--v8",action="store_true")
args=parser.parse_args()
out = ROOT/("output/v8/density" if args.v8 else "output/v7/strata75")
out.mkdir(exist_ok=True,parents=True)
video.OUT=out
label="before" if args.before else "after"

def measure_year():
    with Image.open(out/f"{label}-1440-year.png") as image:
        noise=[]
        for y in range(353,392):
            for x in range(230,425):
                a,b,c=(image.getpixel((col,y))[:3] for col in (x-1,x,x+1))
                noise.append(max(abs(i+k-2*j)*.5 for i,j,k in zip(a,b,c)))
    return dict(samples=len(noise),average=round(mean(noise),2),spikes=sum(n>20 for n in noise))

def exercise(browser,path,w,h):
    page=browser.new_page(viewport={"width":w,"height":h},offline=True,locale="ru-RU",
                          device_scale_factor=2 if w<500 else 1)
    events=[]
    page.on("pageerror",lambda err: events.append(str(err)[:150]))
    page.on("console",lambda msg:events.append(msg.text[:200]) if msg.type in ("error","warning")
            and ("section.frag" in msg.text or msg.type=="error") else None)
    page.add_init_script("""{
      const rotate=CanvasRenderingContext2D.prototype.rotate;
      CanvasRenderingContext2D.prototype.rotate=function(a){
        if(this.canvas.id==='light'&&Math.abs(a-Math.PI/4)<1e-4){
          const m=this.getTransform();
          window.tipY=m.f*this.canvas.clientWidth/this.canvas.width;
        }
        return rotate.call(this,a);
      };
    }""")
    page.goto(path.resolve().as_uri())
    page.wait_for_timeout(1000)
    assert not events,events
    page.wait_for_selector("#crystal[data-engine=webgl2][data-material=ready]",timeout=20000)
    def settle():
        page.wait_for_timeout(80)
        page.wait_for_selector('#light[aria-busy=false]',timeout=8000)
    def snap(name):
        page.screenshot(path=out/f"{label}-{w}-{name}.png")
    def scroll(delta):
        box=page.locator("#light").bounding_box()
        page.mouse.move(w*.34,box['y']+box['height']*.31)
        page.mouse.wheel(0,delta)
        settle()
    def selected():
        return page.locator('#timeline [aria-pressed=true]').inner_text().strip()
    group=page.locator("#distribution")
    settle()
    film=video.Film(page,path.parent) if args.film and w==1440 else None
    page.locator('#timeline button[aria-label^="2024,"]').click()
    page.mouse.move(w-2,2)
    settle()
    expect(group).to_be_visible()
    snap("year")
    if film:page.wait_for_timeout(650)
    scroll(110)
    previous=selected()
    data=dict(width=w,previous=previous,group=group.is_visible())
    if w==1440:data["texture"]=measure_year()
    print(data,flush=True)
    snap("scroll")
    if not args.before:
        assert previous=="2023" and data["group"],data
        for year in ["2024","2025","2026","2026"]:
            scroll(-110)
            assert selected()==year,selected()
        expect(page.locator("#next")).to_be_disabled()
        page.locator('#timeline button[aria-label^="2024,"]').click()
        settle()
        page.locator("#zoom button").nth(1).click()
        settle()
        expect(group).to_be_visible()
        page.locator('#timeline button[aria-label^="Июн" i]').click()
        settle()
        scroll(110)
        assert selected().lower()=="май",selected()
        expect(group).to_be_visible()
        data["month"]=selected()
        snap("month")
        page.keyboard.press("ArrowUp")
        settle()
        assert selected().lower()=="июн",selected()
        page.locator("#zoom button").nth(0).click()
        settle()
        page.locator('#timeline button[aria-label^="2015,"]').click()
        settle()
        scroll(110)
        assert selected()=="2015"
        expect(page.locator("#prev")).to_be_disabled()
        page.locator("#zoom button").nth(2).click()
        settle()
        day=selected()
        assert not group.is_visible(),day
        expect(page.locator("#next")).to_have_attribute("aria-label","Следующий период")
        page.locator("#next:not([disabled]), #prev:not([disabled])").first.click()
        settle()
        assert selected()!=day,day
        expect(page.locator("#next")).to_have_attribute("aria-label","Следующий период")
        page.locator("#zoom button").nth(0).click()
        settle()
    page.locator("#search").fill("2024 №2480")
    page.locator("#search").press("Enter")
    expect(page.locator("#headline")).to_contain_text("2480")
    page.mouse.move(2,2)
    settle()
    snap("letter")
    points=[page.evaluate("tipY")]
    for i in range(2481,2489):
        scroll(-110)
        expect(page.locator("#headline")).to_contain_text(str(i))
        points.append(page.evaluate("tipY"))
    data["steps"]=[round(a-b,2) for a,b in zip(points,points[1:])]
    if not args.before:
        scroll(110)
        expect(page.locator("#headline")).to_contain_text("2487")
        data["reverse"]=round(page.evaluate("tipY")-points[-1],2)
        assert data["reverse"]>3,data
        snap("reverse")
    if film:film.finish()
    assert not events,events
    page.close()
    return data

with tempfile.TemporaryDirectory() as directory,sync_playwright() as pw:
    sample=Path(directory)/"atlas.html"
    create(sample,ROOT/"output/v7/inbox-autopsy-v7.4.zip" if args.before else None)
    browser=pw.chromium.launch(channel="msedge")
    rows=[]
    for w,h in [(1440,900),(390,844)]:
        rows.append(exercise(browser,sample,w,h))
        print(rows[-1],flush=True)
    browser.close()
    (out/(label+".json")).write_text(json.dumps(rows,indent=2),encoding="utf8")
    if not args.before:
        assert all(3<step<26 for row in rows for step in row["steps"]),rows
        assert rows[0]["texture"]["spikes"]<100,rows
