import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
import v7_acceptance as capture

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument("--before",action="store_true")
args=parser.parse_args()
out=ROOT/"output/v81"/("baseline" if args.before else "review")
out.mkdir(exist_ok=True,parents=True)
capture.OUT=out
assert hashlib.sha256((ROOT/"fixtures/demo_founder_500.mbox").read_bytes()).hexdigest()=="a780fa8271636dd39b17159de18ed24e5c06a7215f8b2c477d3275f278644642"

with tempfile.TemporaryDirectory() as temp,sync_playwright() as pw:
    demo=Path(temp)/"synthetic"
    subprocess.run([sys.executable,"-B","-X","utf8",str(ROOT/"scripts/autopsy.py"),"--demo","--workdir",str(demo)],
                   check=True,stdout=subprocess.DEVNULL,cwd=ROOT)
    browser=pw.chromium.launch(channel="msedge")
    p=browser.new_page(viewport={"width":1440,"height":900},offline=True,locale="ru-RU")
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)[:120]))
    p.on('request',lambda r:errors.append('network') if r.url.startswith(("http:","https:")) else None)
    p.add_init_script("""{
      window.trace={frames:[],events:[],cost:[],long:[]};
      const tick=t=>{trace.frames.push(Math.round(t));requestAnimationFrame(tick)};
      requestAnimationFrame(tick);
      new PerformanceObserver(l=>{for(const e of l.getEntries())trace.long.push([Math.round(e.startTime),Math.round(e.duration)])})
        .observe({type:"longtask",buffered:true});
      for(const [proto,keys] of [[WebGL2RenderingContext.prototype,["getShaderParameter","getProgramParameter","texImage2D","generateMipmap","drawArrays"]],[HTMLCanvasElement.prototype,["getContext"]]]){
        for(const key of keys){
          const f=proto[key];
          proto[key]=function(...a){
            const t=performance.now(),r=f.apply(this,a),ms=performance.now()-t;
            if(ms>4)trace.cost.push([key,Math.round(t),Math.round(ms)]);
            return r;
          }
        }
      }
      addEventListener('pointerdown',e=>{
        const s=document.createElement("div");
        s.style.cssText="pointer-events:none;position:fixed;z-index:99999;width:22px;height:22px;border-radius:50%;border:1px solid #f5e4c6;background:#ffe6aa24;left:"+(e.clientX-11)+"px;top:"+(e.clientY-11)+"px";
        document.body.append(s);
        s.animate([{opacity:1,transform:"scale(.45)"},{opacity:0,transform:"scale(2.1)"}],350).finished.then(()=>s.remove());
      },true);
    }""")
    film=capture.Film(p,temp)
    p.goto((demo/"inbox-autopsy-report.html").as_uri(),wait_until="commit")
    p.wait_for_selector("#crystal[data-engine=webgl2][data-material=ready]",timeout=45000)
    pause=p.wait_for_timeout
    def mark(name):
        p.evaluate("n=>trace.events.push([n,Math.round(performance.now())])",name)
    def click(selector,delay=900):
        mark(selector)
        p.locator(selector).first.click(timeout=6000)
        pause(delay)
    def wheel(delta,delay=740):
        mark("wheel "+str(delta))
        p.mouse.move(435,392)
        p.mouse.wheel(0,delta)
        pause(delay)
    pause(1000)
    p.screenshot(path=out/"home.png")
    click("#all-links",2100)
    expect(p.locator("#drawer blockquote").first).to_be_visible()
    p.keyboard.press("Escape")
    pause(760)
    click("#linked",1250)
    click('#timeline button[aria-label^="2025,"]')
    wheel(120)
    wheel(120)
    wheel(-120)
    click("#zoom button:nth-child(2)")
    click('#timeline button[aria-label^="Июн" i]')
    wheel(120)
    wheel(-120)
    click("#zoom button:nth-child(3)")
    click("#zoom button:nth-child(1)")
    click("#search",340)
    p.locator("#search").press_sequentially("Krypton",delay=90)
    pause(840)
    p.keyboard.press("Enter")
    pause(1000)
    wheel(120,490)
    wheel(120,490)
    wheel(-120,490)
    wheel(-120,700)
    click("#read",1750)
    p.keyboard.press("Escape")
    pause(720)
    click("#findings",800)
    p.mouse.move(1230,503)
    for _ in range(7):
        p.mouse.wheel(0,65)
        pause(85)
    pause(750)
    p.keyboard.press("Escape")
    pause(850)
    click('#filters [data-vein="money"]',950)
    click('#filters [data-vein="archive"]',1000)
    p.mouse.move(8,8)
    pause(750)
    mark("finish")
    trace=p.evaluate("""()=>({...trace,marks:performance.getEntriesByType('mark').map(m=>[m.name,Math.round(m.startTime)])})""")
    (out/"timeline.json").write_text(json.dumps(trace),encoding="utf8")
    film.finish()
    assert not errors,errors
    browser.close()
    print(trace["marks"],trace["long"][:15],sorted(trace["cost"],key=lambda c:-c[2])[:8])
    print("WALKTHROUGH_OK")
