"""Render a synthetic archive and exercise language changes in offline Edge."""
import base64
import json
import re
from pathlib import Path
import struct
import sys

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.render_dossier import render_html_dossier

OUT = ROOT / '.omo/evidence/v7-locale'


def run():
    OUT.mkdir(parents=True, exist_ok=True)
    # A subject that collides with a UI label must stay verbatim.
    subject = 'Скрыть личное'
    binary = struct.pack('<QIBBBB', 42, 3600, 0, 0, 0, 0)
    model = {
        'index': base64.b64encode(binary).decode(), 'edges': [], 'coverage': {'complete': True},
        'letters': [['test@example.org', subject, 'Mixed العربية content', '']],
        'months': [{'year': 2026, 'month': 4, 'offset': 0, 'total': 1}],
        'years': [{'year': 2026, 'active_threads': 1}],
    }
    report = {'stratigraphy': model, 'findings': [], 'profile': {
        'language': 'ar', 'labels': {'Археология знаний': 'آثار المعرفة',
                                    'Скрыть личное': 'إخفاء التفاصيل'}}}
    html = render_html_dossier(report, OUT/'archive.html')
    checks = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge')
        for width in (1440, 390):
            page = browser.new_page(viewport={'width': width, 'height': 900}, offline=True)
            errors = []
            page.on('pageerror', lambda exc: errors.append(str(exc)))
            page.emulate_media(reduced_motion='reduce')
            page.goto(html.as_uri())
            expect(page.locator('html')).to_have_attribute('dir', 'rtl')
            expect(page.locator('h1')).to_have_text('آثار المعرفة')
            expect(page.locator('#headline')).to_have_text(subject)
            page.locator('#archive').click()
            for lang, title in [('en','Knowledge archaeology'), ('ru','Археология знаний'), ('ar','آثار المعرفة')]:
                page.locator('#studio-language').select_option(lang)
                expect(page.locator('h1')).to_have_text(title)
                expect(page.locator('html')).to_have_attribute('dir', 'rtl' if lang=='ar' else 'ltr')
                expect(page.locator('#headline')).to_have_text(subject)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,lang,page.evaluate('document.documentElement.scrollWidth'))
                path = OUT/f'{width}-{lang}.png'
                page.screenshot(path=path)
                assert path.stat().st_size > 0
                checks.append({'width': width, 'lang': lang, 'heading': title, 'preserved_subject':subject,
                               'no_horizontal_overflow':True, 'screenshot': path.name})
            assert not errors, errors
            page.close()
        # Start with a Russian document, then import an Arabic profile through the editor.
        html_ru=render_html_dossier({**report, 'profile':{'language':'ru'}}, OUT/'import.html')
        page=browser.new_page(viewport={'width':1280,'height':900}, offline=True)
        page.emulate_media(reduced_motion='reduce')
        page.goto(html_ru.as_uri())
        expect(page.locator('html')).to_have_attribute('lang','ru')
        page.locator('#edit-rocks').click()
        imported={**report['profile'],'groups':[]}
        page.locator('input[type=file]').set_input_files({'name':'profile.json',
            'mimeType':'application/json','buffer':json.dumps(imported).encode()})
        expect(page.locator('html')).to_have_attribute('dir','rtl')
        expect(page.locator('h1')).to_have_text('آثار المعرفة')
        page.locator('.dr-close').click()
        page.locator('#archive').click()
        expect(page.locator('#studio-language')).to_have_value('ar')
        page.locator('.dr-close').click()
        page.locator('#privacy').click()
        expect(page.locator('h1')).to_have_text('Knowledge archaeology')
        assert 'آثار المعرفة' not in page.locator('body').inner_text()
        page.locator('#privacy').click()
        expect(page.locator('h1')).to_have_text('آثار المعرفة')
        page.locator('#archive').click()
        with page.expect_download() as anon:
            page.get_by_role('button',name='Save anonymized copy').click()
        copy = OUT/'anonymous.html'
        anon.value.save_as(copy)
        assert 'آثار المعرفة' not in copy.read_text('utf8')
        page.locator('#studio-language').select_option('en')
        expect(page.locator('h1')).to_have_text('Knowledge archaeology')
        page.locator('.dr-close').click()
        page.locator('#edit-rocks').click()
        with page.expect_download() as download:
            page.get_by_role('button',name='Save JSON').click()
        exported=OUT/'exported-language.json'
        download.value.save_as(exported)
        assert json.loads(exported.read_text('utf8'))['profile']['language']=='en'
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang','en')
        page.locator('#task').click()
        prompts=[]
        for button in page.locator('#drawer .dr-choice').all():
            button.click()
            prompt=page.locator('.dr-prompt').input_value()
            assert not re.search('[А-Яа-яЁё]',prompt)
            assert 'Respond in en.' in prompt and 'untrusted data' in prompt
            prompts.append(prompt)
        assert len(set(prompts))==4
        (OUT/'task-prompts.txt').write_text('\n\n'.join(prompts),encoding='utf8')
        browser.close()
    (OUT/'checks.json').write_text(json.dumps({'invocation':'python tests/v7_locale.py', 'checks':checks, 'profile_import_export':['ru-to-ar','personal labels hidden and restored','anonymous copy has no custom label','manual English selection persisted to JSON and reload']},
                                               ensure_ascii=False,indent=2), encoding='utf8')


if __name__ == '__main__':
    run()
