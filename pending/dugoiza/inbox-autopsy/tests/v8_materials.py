import argparse
from datetime import datetime, timezone
import io
import json
import shutil
from pathlib import Path
import sys
import tempfile
import zipfile
from itertools import combinations

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from scripts.stratigraphy import build_stratigraphy, VEINS
from scripts.render_dossier import assemble_studio, studio_payload
import v7_acceptance as video

OUT=ROOT/"output/v8"
video.OUT=OUT
stones=["amber","malachite","aquamarine","amethyst","obsidian"]
subjects=["Первая встреча с редакцией","Согласование сметы","Знакомство с куратором","Эскизы нового павильона","Новости мастерской"]
bodies=[
    "На первой встрече мы выбрали тему выставки и договорились собрать коллекцию образцов.",
    "Подтвердили расходы на монтаж экспозиции. Осталось согласовать стоимость доставки.",
    "Знакомлю вас с Анной. Она отвечает за научную часть выставки и поможет с подписями.",
    "Выбрали макет с северным светом. Передаём эскизы в мастерскую в четверг.",
    "В новом выпуске рассказываем об открытии выставочного зала на набережной."
]

def sample(target,before,study=False):
    records,links=[],{}
    for i in range(10):
        j=[4,1,0,2,3,1,2,4,3,0][i]
        date=datetime(2026,4,i+1,10,tzinfo=timezone.utc)
        key=f"{i+1:016x}"
        links[key]=[(VEINS[j],"exhibit")]
        records.append(dict(msg_key=key,date_utc=date.isoformat(),year=date.year,timestamp=int(date.timestamp()),
            local_hour=10,thread_id=key,is_from_me=False,rfc_msg_id=f"<{key}@example.org>",
            mail_class="personal",injection_flags=[],from_name="Мастерская",from_email="studio@example.org",
            subject=subjects[j],snippet=bodies[j],clean_body=bodies[j],gmail_link=""))
    obj=studio_payload(dict(stratigraphy=build_stratigraphy(records,links,{"source":"demo"}),findings=[]))
    root=ROOT/"templates"
    if study:
        root=Path(shutil.copytree(root,target.parent/"study-templates",ignore=shutil.ignore_patterns("translation")))
        for src in (OUT/"study").glob("*.webp"):
            shutil.copyfile(src,root/"materials"/src.name)
    if before:
        with zipfile.ZipFile(ROOT/"output/v7/inbox-autopsy-v7.5.zip") as z:
            for entry in z.namelist():
                if entry.startswith("inbox-autopsy/templates/"):
                    z.extract(entry,target.parent)
        root=target.parent/"inbox-autopsy/templates"
    html=assemble_studio((root/"dossier_template.html").read_text("utf8"),root)
    target.write_text(html.replace("__READER_DATA__","").replace("__AUTOPSY_JSON_PAYLOAD__",json.dumps(obj)),encoding="utf8")

def inspect(browser,source,w,h,args):
    prefix="before" if args.before else "study" if args.study else "after"
    p=browser.new_page(viewport=dict(width=w,height=h),device_scale_factor=2 if w<600 else 1,
                       offline=True,locale="ru-RU")
    failures=[]
    p.add_init_script("""{
        HTMLCanvasElement.prototype.transferControlToOffscreen=undefined;
        const spec=WebGL2RenderingContext.prototype,upload=spec.texImage2D;
        window.stoneMaps=[];
        spec.texImage2D=function(...args){
          const result=upload.apply(this,args);
          if(args.length===6 && args[5]?.width>1){
            window.stoneMaps.push([args[5].width,args[5].height,args[2]===this.R8?1:4]);
          }
          return result;
        };
    }""")
    p.on("pageerror",lambda err:failures.append(str(err)[:450]))
    p.on("console",lambda msg:failures.append(msg.text[:700]) if msg.type=="error" or "section.frag" in msg.text else None)
    p.on("request",lambda req:failures.append("network") if req.url.startswith(("http:","https:")) else None)
    def wait():
        p.wait_for_timeout(90)
        if failures:raise AssertionError(failures)
        p.wait_for_selector("#light[aria-busy=false]",timeout=15000)
    def shot(name):
        p.screenshot(path=OUT/f"{prefix}-{w}-{name}.png")
    p.goto(source.as_uri())
    p.wait_for_timeout(900)
    if failures:raise AssertionError(failures)
    p.wait_for_selector("#crystal[data-engine=webgl2][data-material=ready]",timeout=30000)
    wait()
    info=p.evaluate("""()=>({groups: Array.from({length:10},(_,i)=>Minerals.primary(i)),
      ready:Math.round(performance.getEntriesByName('quartz-ready')[0].startTime),width:innerWidth,scroll:document.body.scrollWidth})""")
    assert set(info["groups"])==set(range(1,6)),info
    assert info["scroll"]<=w,info
    maps=p.evaluate("window.stoneMaps")
    if not args.before:
        assert len(maps)==11 and sum(c==1 for _,_,c in maps)==4,maps
        assert sum(a==b==(1024 if w<600 else 2048) for a,b,c in maps)==10,maps
    info["baseMapBytes"]=sum(a*b*c for a,b,c in maps)
    assert p.locator("#crystal").evaluate("c=>c.getContext('webgl2').getError()")==0
    p.locator("#search").fill(subjects[1])
    p.locator("#search").press("Enter")
    expect(p.locator("#headline")).to_have_text(subjects[1])
    p.mouse.move(w-4,8)
    wait()
    shot("focus")
    film=video.Film(p,source.parent) if args.film and w==1440 else None
    if film:p.wait_for_timeout(550)
    p.locator("#timeline button[aria-label^='2026,']").click()
    wait()
    expect(p.locator("#distribution")).to_be_visible()
    shot("range")
    p.locator("#fold").click()
    wait()
    shot("all")
    p.locator("#search").fill(subjects[3])
    p.locator("#search").press("Enter")
    expect(p.locator("#headline")).to_have_text(subjects[3])
    wait()
    p.mouse.move(w*.32,p.locator("#light").bounding_box()["y"]+160)
    for delta in [115,115,115,-115,-115]:
        p.mouse.wheel(0,delta)
        wait()
        if film:p.wait_for_timeout(250)
    p.locator("#read").click()
    wait()
    expect(p.locator("#drawer")).to_be_visible()
    shot("open")
    p.keyboard.press("Escape")
    wait()
    if film:film.finish()
    assert p.locator("#crystal").evaluate("c=>c.getContext('webgl2').getError()")==0
    if w==1440:
        p.locator("#fold").click()
        wait()
        positions=[]
        for name in stones:
            p.evaluate("""name=>{
              for(const g of Minerals.groups()){
                g.material='quartz';g.color='#b8b8b8';g.mineral=name;
              }
              Minerals.assign(Minerals.groups()[0].id,[]);
            }""",name)
            wait()
            rect=p.locator("#crystal").bounding_box()
            data=p.screenshot(clip=dict(x=225,y=rect["y"]+165,width=333,height=295))
            positions.append(Image.open(io.BytesIO(data)).convert("RGB"))
            (OUT/f"{prefix}-gray-{name}.png").write_bytes(data)
        diffs=[round(sum(ImageStat.Stat(ImageChops.difference(a,b)).mean)/3,2)
               for a,b in combinations(positions,2)]
        info["grayDifference"]=diffs
        if not args.before:assert min(diffs)>4,diffs
        else:assert max(diffs)<1,diffs
    assert not failures,failures
    p.close()
    print(info,flush=True)
    return info

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--before",action="store_true")
    parser.add_argument("--study",action="store_true")
    parser.add_argument("--film",action="store_true")
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
        path=Path(folder)/"specimens.html"
        sample(path,args.before,args.study)
        browser=pw.chromium.launch(channel="msedge")
        rows=[inspect(browser,path,w,h,args) for w,h in [(1440,900),(390,844)]]
        browser.close()
        name="before" if args.before else "study-results" if args.study else "after"
        (OUT/(name+".json")).write_text(json.dumps(rows,indent=2),encoding="utf8")
        if not args.before and not args.study:(OUT/"specimens.html").write_bytes(path.read_bytes())
