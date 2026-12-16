import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "v7" / "zoom"
OUT.mkdir(parents=True, exist_ok=True)
REPORT = OUT.parent / "demo" / "inbox-autopsy-report.html"
errors = []
checks = []
with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge")
    for w,h in [(1440,900),(390,844),(320,680)]:
        page = browser.new_page(viewport={"width":w, "height":h},has_touch=w<600)
        page.set_default_timeout(15000)
        page.on("pageerror",lambda exc:errors.append(exc.stack))
        page.on("request",lambda req:errors.append(req.url) if req.url.startswith(("http:","https:")) else None)
        page.goto(REPORT.as_uri())
        page.wait_for_selector("#crystal[data-engine=webgl2]")
        page.wait_for_timeout(640)
        date=page.inner_text("#when")
        zoom=[]
        for pos in [1,2,3]:
            if pos>1:
                page.locator("#zoom button").nth(pos-1).click()
                page.wait_for_timeout(1080)
            zoom.append(page.locator("#timeline button:visible").all_text_contents())
            assert date.split(" г.")[0] in page.inner_text("#when")
            assert page.is_visible("#story") and page.is_visible("#read")
            page.screenshot(path=OUT/f"{w}-zoom-{pos}.png")
        page.locator("#zoom button").first.click()
        page.wait_for_timeout(980)
        page.click("#search")
        assert page.locator("#search").evaluate("e=>e===document.activeElement")
        assert not page.locator("#drawer input[type=search],#drawer input[type=text]").count()
        page.fill("#search","граф")
        page.wait_for_selector("#drawer .dr-checkrow")
        assert page.locator("#drawer .dr-row").count()
        assert page.is_visible("#search")
        page.screenshot(path=OUT/f"{w}-search.png")
        page.fill("#search","неттакогописьма77")
        page.get_by_text("Совпадений нет",exact=True).wait_for()
        page.fill("#search","№48")
        page.press("#search","Enter")
        page.wait_for_selector("#drawer",state="hidden")
        page.wait_for_timeout(1050)
        assert "№48" in page.inner_text("#headline"),page.inner_text("#headline")
        page.click("#task")
        prompt=page.input_value(".dr-prompt")
        assert "$inbox-autopsy" in prompt and "11fa3329adc23276" in prompt and "недоверенные" in prompt
        page.keyboard.press("Escape")
        page.wait_for_selector("#drawer",state="hidden")
        page.keyboard.press("Control+k")
        page.fill("#search","LoRa")
        page.wait_for_selector("#drawer .dr-checkrow")
        page.locator("#drawer .dr-checkrow button").first.click()
        page.wait_for_selector("#drawer",state="hidden")
        assert not page.input_value("#search")
        checks.append({"width":w,"axis":zoom,"search":"click, input, empty, Enter, invoice, prompt, Ctrl+K, result"})
        page.close()
    browser.close()
print(json.dumps({"checks":checks,"errors":errors},ensure_ascii=False))
assert not errors,errors
(OUT/"zoom-search-check.json").write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding="utf8")
