from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/v7/release-checks"
args = argparse.ArgumentParser()
args.add_argument("--private", type=Path)
args.add_argument("--strict", action="store_true")
options = args.parse_args()
public = options.private is None
report = options.private or ROOT / "output/v7/plain/inbox-autopsy-report.html"
if public:
    OUT.mkdir(parents=True, exist_ok=True)


def layout(page):
    return page.evaluate("""() => {
      const shown = node => node && !node.hidden && node.getClientRects().length;
      const box = id => document.querySelector('#'+id)?.getBoundingClientRect();
      const issues = [];
      for(const id of ['archive','date-picker','read','task','nearby','multi','prev','next','search','period','all-links','linked','fold']){
        const node = document.getElementById(id);
        if(!shown(node)) continue;
        const b=box(id), x=b.x+b.width*.5,y=b.y+b.height*.5;
        if (b.left < -1 || b.right > innerWidth+1 || b.top<0 || b.bottom>innerHeight+1)issues.push(id+':offscreen');
        if (!node.contains(document.elementFromPoint(x,y)))issues.push(id+':occluded');
      }
      for(const [a,b] of [['tools','task'],['read','tools'],['period','story'],['tools','zoom'],['archive','date-picker'],['story','finder']]){
        const p=box(a),q=box(b);
        if(p?.width&&q?.width&&Math.min(p.bottom,q.bottom)>Math.max(p.top,q.top)+1&&Math.min(p.right,q.right)>Math.max(p.left,q.left)+1)issues.push(a+'+'+b);
      }
      if(document.documentElement.scrollWidth>innerWidth+1)issues.push('horizontal-scroll');
      return issues;
    }""")


def check(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, offline=True, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append("pageerror"))
    page.on("request", lambda req: errors.append("remote") if req.url.startswith(("http:", "https:")) else None)
    page.set_default_timeout(14000)
    page.goto(report.resolve().as_uri(), timeout=60000)
    page.wait_for_selector("#crystal[data-material=ready]", timeout=60000)
    expect(page.locator("#read")).to_be_visible()
    page.evaluate("document.fonts.ready")
    def shot(label):
        page.wait_for_timeout(250)
        if public:
            page.screenshot(path=OUT/f"{width}-{label}.png")
    shot("start")
    issues = layout(page)
    count = page.locator("#archive").inner_text()
    if not public:
        page.locator("#privacy").click()
        expect(page.locator("#task")).to_be_hidden()
        page.locator("#privacy").click()
        saved = report.with_name(".inbox-autopsy-v7.json")
        if saved.exists():
            data = json.loads(saved.read_text(encoding="utf-8"))
            key, reviews = data.get("focus"), data.get("reviews", {})
            visited = set()
            while key in reviews and key not in visited and len(visited) < 6:
                visited.add(key)
                row = reviews[key]
                if page.locator("#headline").inner_text() != row["title"]:
                    raise AssertionError("Reviewed story did not follow the chosen event")
                issues += layout(page)
                page.locator("#read").click()
                expect(page.locator("#drawer .dr-proof").first).to_be_visible()
                if row["quote"].split() != page.locator("#drawer .dr-proof").first.inner_text().split():
                    raise AssertionError("Source quote mismatch")
                page.keyboard.press("Escape")
                if not row.get("links") or row["links"][0]["key"] not in reviews:
                    break
                key = row["links"][0]["key"]
                page.locator("#linked").click()
            print(json.dumps([width, "verified events", len(visited)]), flush=True)
    page.locator("#read").click()
    expect(page.locator("#drawer")).to_be_visible()
    shot("opened")
    page.keyboard.press("Escape")
    page.keyboard.press("ArrowUp")
    shot("next")
    issues += layout(page)
    page.locator("#search").click()
    page.locator("#search").fill("2025")
    first_match = page.locator("#drawer .dr-found .dr-checkrow .dr-row").first
    expect(first_match).to_be_visible()
    first_match.click()
    expect(page.locator("#drawer")).to_be_hidden()
    expect(page.locator("#read")).to_be_visible()
    shot("result")
    issues += layout(page)
    print(json.dumps([width, height, count, sorted(set(issues)), errors],ensure_ascii=False),flush=True)
    page.close()
    assert not errors
    return issues


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge")
    sizes = [(1440,900),(390,844),(320,568),(1024,650),(768,800),(1366,768)]
    if not public:
        sizes = sizes[:2]
    failures = [check(browser,*s) for s in sizes]
    browser.close()
    if options.strict:
        assert not any(failures)
