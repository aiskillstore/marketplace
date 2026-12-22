import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/launch"
QA = OUT / "qa"
LIVE = "https://dugoiza.github.io/inbox-autopsy/"


def check(browser, base, lang, w, h, full):
    phone = w < 760
    page = browser.new_page(viewport={"width": w, "height": h}, has_touch=phone,
                            locale="ru-RU" if lang == "en" else "en-US")
    tag = ("live-" if base == LIVE else "") + f"{lang}-{w}"
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    def serve(route):
        url = route.request.url
        if url not in (base, base + "ru/"):
            errors.append("Unexpected network request")
            route.abort()
        elif base == LIVE:
            route.continue_()
        else:
            route.fulfill(path=OUT / "site" / url[len(base):] / "index.html", content_type="text/html")
    page.route("**/*", serve)
    page.set_default_timeout(12000)
    url = base + ("ru/" if lang == "ru" else "")
    assert page.goto(url, timeout=60000).status == 200
    page.wait_for_selector("#crystal[data-engine=webgl2][data-material=ready]", timeout=30000)
    page.wait_for_timeout(850)

    def shot(name):
        page.screenshot(path=QA / f"{tag}-{name}.png")

    def close():
        page.keyboard.press("Escape")
        page.wait_for_timeout(650)

    shot("start")
    print(tag, page.title(), page.locator("#headline").inner_text(), errors, flush=True)
    assert page.locator("html").get_attribute("lang") == lang
    assert "568" in page.locator("#archive").inner_text()
    assert ("Four years later" if lang == "en" else "Спустя четыре года") in page.locator("#headline").inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("#task,#privacy,#edit-rocks").evaluate_all(
        "els => els.every(el => !el.getClientRects().length)")
    rects = page.locator("header > *").evaluate_all(
        "els=>els.filter(el=>el.offsetWidth).map(el=>[el.id,el.getBoundingClientRect().toJSON()])")
    for i, (key, rect) in enumerate(rects):
        assert rect["x"] >= -1 and rect["right"] <= w + 1, (tag, key, rect)
        for other, r in rects[:i]:
            assert (min(rect["right"], r["right"]) - max(rect["left"], r["left"]) < 1 or
                    min(rect["bottom"], r["bottom"]) - max(rect["top"], r["top"]) < 1), (tag, key, other, rects)
    if full:
        page.locator("#all-links").click()
        page.wait_for_selector("#drawer blockquote")
        page.wait_for_timeout(700)
        shot("quotes")
        assert "семинар" in page.locator("#drawer blockquote").first.text_content()
        assert "Игорь" in page.locator("#drawer .dr-compare").first.text_content()
        if lang == "en":
            assert page.locator("#drawer .dr-translation").count() == 2
        close()
        page.locator("#linked").click()
        page.wait_for_timeout(1000)
        page.locator("#read").click()
        page.wait_for_selector(".mr-text")
        page.wait_for_timeout(600)
        shot("message")
        assert "Игорь" in page.locator(".mr-text").first.text_content()
        close()
        page.locator('#timeline button[aria-label^="2024,"]').click()
        page.wait_for_timeout(900)
        selected = page.locator('#timeline [aria-pressed=true]')
        assert selected.first.inner_text() == "2024"
        if lang == "en":
            assert page.locator("#headline").inner_text().endswith(" messages")
        if phone:
            page.locator("#prev").tap()
        else:
            box = page.locator("#light").bounding_box()
            page.mouse.move(w * .32, box["y"] + box["height"] * .32)
            page.mouse.wheel(0, 120)
        page.wait_for_timeout(950)
        assert selected.first.inner_text() != "2024"
        page.locator("#search").fill("Krypton")
        page.wait_for_selector("#drawer .dr-row")
        page.keyboard.press("Enter")
        page.wait_for_timeout(700)
        assert page.locator("#search").get_attribute("aria-expanded") == "false"
    page.locator("#try-skill").click()
    page.wait_for_selector("#install[open]")
    shot("install")
    assert page.locator("#install .get").get_attribute("href").endswith("inbox-autopsy-v8.1.1.zip")
    assert page.locator("#install").evaluate("el=>el.scrollWidth<=el.clientWidth")
    close()
    assert not page.locator("#install").is_visible()
    if full:
        page.locator("#switch").click()
        page.wait_for_url(base + ("ru/" if lang == "en" else ""))
        assert page.locator("html").get_attribute("lang") != lang
    assert not errors, errors
    page.close()
    print(tag, "PASS", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    QA.mkdir(parents=True, exist_ok=True)
    base = LIVE if args.live else "https://demo.invalid/inbox-autopsy/"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="msedge")
        failed = []
        for case in [("en", 1440, 900, True), ("ru", 390, 844, True),
                     ("ru", 320, 720, False), ("ru", 768, 920, False)]:
            try:
                check(browser, base, *case)
            except Exception as e:
                import traceback
                traceback.print_exc(limit=2)
                failed.append((case, repr(e)[:360]))
                print("FAIL", failed[-1], flush=True)
            finally:
                for ctx in browser.contexts:
                    ctx.close()
        browser.close()
        assert not failed, failed


if __name__ == "__main__":
    main()
