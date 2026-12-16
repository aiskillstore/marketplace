import argparse
from email.message import EmailMessage
import mailbox
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect


root = Path(__file__).resolve().parents[1]
out = root / "output/v7/reader"
out.mkdir(exist_ok=True)
parser = argparse.ArgumentParser()
parser.add_argument("--private", type=Path)
args = parser.parse_args()


def build(directory):
    path = directory / "sample.mbox"
    box = mailbox.mbox(path)
    for i, (subject, text) in enumerate([
        ("Orchid workshop", "Hello! Thank you for joining our workshop. "
         "Our studio has been working on the design project for several months. "
         "We would like to share the latest version of the presentation. "
         "The team is preparing new materials for the next stage of the project. "
         "We are planning to invite the entire design department to this meeting. "
         "Please sign the contract by Friday. The room number is 4735."),
        ("Совещание в апреле", "Пожалуйста, пришлите договор до пятницы. Номер комнаты 8246."),
        ("Test reading", "Please review our notes. " * 70 + "Our room number is 3928."),
        ("Короткая записка","Обсудим макеты завтра."),
        ("Workshop materials", ""),
    ]):
        msg = EmailMessage()
        msg["Date"] = f"Mon, 0{i+1} Apr 2024 11:00:00 +0000"
        msg["Message-ID"] = f"<test{i}@mail.example>"
        msg["From"] = "Studio <studio@example.org>"
        msg["To"] = "me@example.com"
        msg["Subject"] = subject
        msg.set_content(text)
        box.add(msg)
    box.close()
    subprocess.run([sys.executable, "-B", "-X", "utf8", "scripts/autopsy.py", "--path", str(path),
                    "--workdir", str(directory / "archive"), "--me", "me@example.com"], cwd=root,
                   stdout=subprocess.DEVNULL, check=True)
    return directory / "archive/inbox-autopsy-report.html"


def choose(page, query):
    page.locator("#search").click()
    page.locator("#search").fill(query)
    page.locator("#drawer .dr-found .dr-checkrow .dr-row").first.click()
    expect(page.locator("#drawer")).to_be_hidden()
    if not args.private and query=="Orchid":
        expect(page.locator("#excerpt")).to_contain_text("пятниц",timeout=20000)
    page.locator("#read").click()
    if page.locator("#drawer").get_attribute("data-mode") == "finding":
        page.locator("#drawer .dr-row").first.click()
    page.locator(".mr-text").wait_for()


def has_translation(p):
    p.locator('.mr-text[data-translated="true"]').wait_for(timeout=24000)
    assert p.locator(".mr-text").evaluate("e=>/[а-яё]{3,}/iu.test(e.textContent)")


def check(browser, report, w, h):
    page = browser.new_page(viewport={"width":w, "height":h}, offline=True, locale="ru-RU")
    page.set_default_timeout(12000)
    errors = []
    page.add_init_script("""{
        const WebWorker=Worker;
        window.Worker=class extends WebWorker {
            postMessage(...args){
                if(document.readyState==="loading")console.error("premature worker input");
                super.postMessage(...args);
            }
        };
    }""")
    page.on("console",lambda message:errors.append("console") if message.type=="error" else None)
    page.on("pageerror", lambda e:errors.append("js"))
    page.on("request", lambda r:errors.append("network") if r.url.startswith(("http:", "https:")) else None)
    page.goto(report.resolve().as_uri(), timeout=75000)
    page.wait_for_selector("#crystal[data-material=ready]", timeout=50000)
    if args.private:
        try:
            choose(page, "Your")
            if page.locator(".mr-source").input_value() != "en":
                page.locator(".mr-source").select_option("en")
                page.locator(".mr-target").select_option("ru")
                page.locator(".mr-action").click()
            has_translation(page)
            page.locator(".mr-action").click()
            assert page.locator(".mr-text").get_attribute("data-translated") == "false"
            page.keyboard.press("Escape")
            page.locator("#privacy").click()
            assert page.locator(".mr-text").count()==0
            assert not errors
            print("PRIVATE_TRANSLATION_OK",w)
        except Exception:
            raise RuntimeError("Private interaction failed, details suppressed.") from None
        finally:
            page.close()
        return
    page.locator("#fold").click()
    page.locator("#resume").hover()
    page.wait_for_timeout(260)
    assert page.locator("#resume").evaluate("e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'")
    choose(page, "Orchid")
    has_translation(page)
    full=page.locator(".mr-text")
    expect(full).to_contain_text("4735")
    expect(page.locator(".mr-short")).to_be_visible()
    expect(page.locator(".mr-short")).to_contain_text("пятниц")
    expect(page.locator("#drawer-title")).not_to_have_text("Orchid workshop")
    assert page.locator("#drawer").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
    page.wait_for_timeout(500)
    page.screenshot(path=out/f"reader-{w}.png")
    page.locator(".mr-action").click()
    expect(full).to_contain_text("Please sign the contract")
    expect(page.locator(".mr-short")).to_contain_text("пятниц")
    expect(page.locator("#drawer-title")).to_have_text("Orchid workshop")
    page.locator(".mr-target").select_option("other")
    page.locator(".mr-custom").fill("суахили")
    page.locator(".mr-action").click()
    prompt=page.locator(".mr-task textarea").input_value()
    assert "суахили" in prompt and "--msg " in prompt and "Orchid" not in prompt and "PATH_TO_INDEX" not in prompt
    page.keyboard.press("Escape")
    choose(page,"апреле")
    page.locator(".mr-action").click()
    expect(full).to_have_attribute("data-translated","true",timeout=20000)
    expect(full).to_contain_text("8246")
    page.keyboard.press("Escape")
    choose(page,"Test reading")
    has_translation(page)
    expect(full).to_contain_text("3928")
    page.locator(".mr-more").click()
    expect(page.locator(".mr-more")).to_have_attribute("aria-expanded","true")
    page.keyboard.press("Escape")
    choose(page,"Короткая записка")
    expect(page.locator(".mr-short")).to_have_text("Обсудим макеты завтра.")
    page.keyboard.press("Escape")
    page.locator("#archive").click()
    page.locator("#studio-language").select_option("en")
    page.keyboard.press("Escape")
    expect(page.locator("#excerpt")).to_have_attribute("data-brief","translated",timeout=20000)
    assert page.locator("#excerpt").evaluate("e=>/[a-z]{4}/i.test(e.textContent)")
    page.reload()
    expect(page.locator("html")).to_have_attribute("lang","en")
    expect(page.locator("#excerpt")).to_have_attribute("data-caption","In brief")
    page.locator("#archive").click()
    page.locator("#studio-language").select_option("ru")
    page.keyboard.press("Escape")
    page.locator("#search").fill("Workshop materials")
    page.locator("#search").press("Enter")
    expect(page.locator("#excerpt")).to_contain_text("только тема",timeout=20000)
    page.locator("#read").click()
    expect(page.locator(".mr-short")).to_contain_text("только тема",timeout=20000)
    page.keyboard.press("Escape")
    page.locator("#privacy").click()
    expect(page.locator("#drawer .mr")).to_have_count(0)
    expect(page.locator("#excerpt")).to_have_text("")
    assert not page.locator("#excerpt").get_attribute("title")
    assert not errors, errors
    page.close()
    print("READER_OK",w)


with TemporaryDirectory() as temp, sync_playwright() as pw:
    source=args.private or build(Path(temp))
    browser=pw.chromium.launch(channel="msedge")
    for w,h in [(1440,900),(390,844)]:
        check(browser,source,w,h)
    browser.close()
