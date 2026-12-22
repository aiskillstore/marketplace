"""Measure the selected seam on the overlay and exercise a dense offline archive."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.stratigraphy import build_stratigraphy
from scripts.render_dossier import assemble_studio, studio_payload

OUT = ROOT / "output/v7"
DEMO = OUT / "demo/inbox-autopsy-report.html"


def stress_file(path):
    origin = datetime(2024, 1, 1, tzinfo=timezone.utc)
    records = []
    for i in range(20000):
        date = origin + timedelta(seconds=60*i)
        records.append(dict(msg_key=f"{i+1:016x}", date_utc=date.isoformat(), year=date.year,
                            timestamp=int(date.timestamp()), local_hour=date.hour, thread_id=i, is_from_me=False,
                            rfc_msg_id=f"<{i}@example.org>", mail_class="personal", injection_flags=0,
                            from_name="Редакция", from_email="news@example.org" if i==15571 else "a@example.net",
                            subject=f"Образец {i:05}", snippet="", gmail_link="", clean_body=""))
    model = build_stratigraphy(records, {}, {"source": "synthetic"})
    payload = studio_payload(dict(stratigraphy=model, findings=[]))
    payload["profile"] = dict(language="ru", groups=[dict(id="editor", name="Редакция", sender="@example.org")])
    templates = ROOT/"templates"
    source = assemble_studio((templates/"dossier_template.html").read_text("utf8"), templates)
    path.write_text(source.replace("__AUTOPSY_JSON_PAYLOAD__", json.dumps(payload)), encoding="utf8")


MEASURE = """canvas=>{
 const ratio=canvas.width/canvas.clientWidth, ctx=canvas.getContext('2d');
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
 const run=x=>{
   const column=Math.round(x*canvas.width);
   let line=[],current=[];
   for(let y=0;y<canvas.height;y++){
     const a=pixels[(y*canvas.width+column)*4+3];
     if(a>=128)current.push(y);
     else { if(current.length>line.length)line=current; current=[] }
   }
   return [line.length, (line[0]+line.at(-1))/2];
 };
 const low=canvas.clientWidth<760?.29:.175;
 const widths=[];
 for(let j=0;j<46;j++){
   const x=low+j*(canvas.clientWidth<760?.004:.0024);
   const step=3/canvas.width;
   const slope=(run(x+step)[1]-run(x-step)[1])/6;
   widths.push(run(x)[0]/ratio/Math.hypot(1,slope));
 }
 widths.sort((a,b)=>a-b);
 return {width:widths[23],lo:widths[2],hi:widths[43],ratio};
}"""


def main():
    observations = []
    errors = []
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
        browser = pw.chromium.launch(channel="msedge")
        def open_page(w, h, dpr, report):
            page = browser.new_page(viewport={"width":w, "height":h}, device_scale_factor=dpr,
                                    reduced_motion="reduce", offline=True, locale="ru-RU")
            page.on("request", lambda r: errors.append(r.url) if r.url.startswith(("http:", "https:")) else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(report.as_uri())
            page.wait_for_selector('#crystal[data-engine=webgl2][data-material=ready]')
            page.evaluate('document.fonts.ready')
            return page
        for w,h,dpr in [(1440,900,1),(390,844,2),(1280,800,2)]:
            page = open_page(w,h,dpr,DEMO)
            if dpr==2:
                page.screenshot(path=OUT/f"retina-{w}.png")
            for step in range(3):
                if step:
                    page.locator("#next").click()
                expect(page.locator("#light")).to_have_attribute("aria-busy","false")
                sample=page.locator("#light").evaluate(MEASURE)
                observations.append(dict(view=w,step=step,**sample))
            page.close()
        report = Path(folder)/"many.html"
        stress_file(report)
        page=open_page(1440,900,1,report)
        expect(page.locator("#archive")).to_contain_text("000")
        page.locator("#search").fill("Образец 15571")
        page.keyboard.press("Enter")
        expect(page.locator("#headline")).to_have_text("Образец 15571")
        page.locator("#next").click()
        expect(page.locator("#headline")).to_have_text("Образец 15572")
        page.locator('[data-vein="editor"]').click()
        expect(page.locator("#headline")).to_have_text("Образец 15571")
        page.screenshot(path=OUT/"many.png")
        page.close()
        browser.close()
    (OUT/"seams.json").write_text(json.dumps(observations,indent=2),"utf8")
    print(observations)
    assert all(2<=sample["width"]<=4 for sample in observations), observations
    assert not errors, errors
    print("20,000 messages, search, next, sender rule and seam widths passed")


if __name__=="__main__":
    main()
