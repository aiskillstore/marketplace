import argparse
import json
from pathlib import Path
from statistics import median
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument("report",type=Path)
parser.add_argument("--runs",type=int,default=3)
parser.add_argument("--width",type=int,default=1440)
parser.add_argument("--canvas",action="store_true")
parser.add_argument("--tag",default="current")
args=parser.parse_args()
out=ROOT/"output"/"v81"
out.mkdir(exist_ok=True,parents=True)

def run(pw):
    browser=pw.chromium.launch(channel="msedge")
    w=args.width
    page=browser.new_page(viewport={"width":w,"height":900 if w>760 else 844},offline=True,
                          device_scale_factor=1 if w>760 else 2,locale="ru-RU")
    errors=[]
    page.on("pageerror",lambda err:errors.append("JS"))
    page.on("request",lambda req:errors.append("external") if req.url.startswith(("http:","https:")) else None)
    if args.canvas:
        page.add_init_script("""{HTMLCanvasElement.prototype.transferControlToOffscreen=undefined;
          let c=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(k,...a){return k==="webgl2"?null:c.call(this,k,...a)}}""")
    page.add_init_script("""{
      window.probe={frames:[],wheel:[],click:0,long:[]};
      new PerformanceObserver(l=>{for(const e of l.getEntries())probe.long.push(Math.round(e.duration))})
        .observe({type:"longtask",buffered:true});
      function frame(t){probe.frames.push(t);requestAnimationFrame(frame)}
      requestAnimationFrame(frame);
      addEventListener("click",e=>{if(e.target.closest("#findings"))probe.click=performance.now()},true);
      addEventListener("wheel",()=>probe.wheel.push(performance.now()),true);
    }""")
    page.goto(args.report.resolve().as_uri(),wait_until="commit",timeout=60000)
    page.wait_for_selector("#crystal[data-engine]",state="attached",timeout=30000)
    page.locator("#findings").click(timeout=10000)
    page.wait_for_selector('#drawer[data-mode=findings]:visible',timeout=12000)
    shown=page.evaluate("Math.round(performance.now())")
    page.keyboard.press("Escape")
    if not args.canvas:page.wait_for_selector('#crystal[data-engine=webgl2][data-material=ready]',timeout=30000)
    page.wait_for_timeout(850)
    result=page.evaluate("""() => {
      const mark=name=>Math.round(performance.getEntriesByName(name)[0]?.startTime||0);
      const gaps=probe.frames.slice(1).map((n,i)=>n-probe.frames[i]);
      return {canvas:mark('archive-ready'),paint:mark('first-contentful-paint'),gpu:mark('quartz-ready'),
        click:Math.round(probe.click),longestTask:Math.max(...probe.long,0),gap:Math.round(Math.max(...gaps,0))};
    }""")
    result["shown"]=shown
    result["engine"]=page.locator("#crystal").get_attribute("data-thread") or page.locator("#crystal").get_attribute("data-engine")
    assert result["engine"]==("canvas2d" if args.canvas else "worker") or args.tag.startswith("before")
    assert result["click"] and not errors,errors
    page.locator('#timeline button[aria-label^="2025,"]').click()
    page.wait_for_timeout(650)
    box=page.locator("#light").bounding_box()
    page.mouse.move(w*.32,box["y"]+box["height"]*.32)
    for i in range(3):
        page.mouse.wheel(0,120)
    page.wait_for_timeout(1150)
    result["wheelEvents"]=page.evaluate("probe.wheel.length")
    result.update(page.evaluate("""() => {
      const start=probe.wheel[0], end=start+950;
      const frames=probe.frames.filter(t=>t>=start&&t<=end);
      const samples=[start,...frames,end];
      const gaps=samples.slice(1).map((t,i)=>t-samples[i]).sort((a,b)=>a-b);
      return {scrollFrames:frames.length,scrollGap:Math.round(gaps.at(-1)),
        scrollP95:Math.round(gaps[Math.floor(.95*gaps.length)])};
    }"""))
    result["threeSteps"]=page.locator('#timeline [aria-pressed=true]').inner_text().strip()=="2022"
    assert not errors,errors
    browser.close()
    return result

with sync_playwright() as pw:
    rows=[]
    for i in range(args.runs):
        rows.append(run(pw))
        print(rows[-1],flush=True)
    values={k:median(row[k] for row in rows) for k in rows[0] if k not in ("threeSteps","engine")}
    print("MEDIAN",values,flush=True)
    (out/(args.tag+".json")).write_text(json.dumps(dict(rows=rows,medians=values),indent=2),encoding="utf8")
    if not args.tag.startswith("before"):
        assert all(row["threeSteps"] and row["scrollFrames"] >= 10 for row in rows),rows
