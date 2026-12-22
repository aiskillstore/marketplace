"""Live mineral editor, rule, multiple membership, JSON and privacy regression."""
import base64
import json
from pathlib import Path
import struct
import tempfile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
STUDIO = ROOT / 'templates/studio'
OUT = ROOT / '.omo/evidence/v7-minerals'


def run():
    OUT.mkdir(exist_ok=True, parents=True)
    raw = struct.pack('<QIBBBB', 31, 0, 1, 1, 0, 0)
    data = {'stratigraphy': {'index': base64.b64encode(raw).decode(),
                             'months': [{'year': 2026, 'month': 4, 'offset': 0, 'total': 1}],
                             'letters': [['author@demo', 'budget', 'synthetic', '']]},
            'findings': [], 'reviews': {'000000000000001f': {'groups': ['knowledge']}}}
    html = ('<!doctype html><meta charset=utf-8><style>body{background:#191919;color:white;width:360px;margin:auto}'
            + (STUDIO/'minerals.css').read_text('utf8') + '</style>'
            + '<script id=autopsy-payload type=application/json>' + json.dumps(data) + '</script><script>'
            + (STUDIO/'archive-model.js').read_text('utf8') + (STUDIO/'minerals.js').read_text('utf8')
            + '</script><body><script>document.body.append(Minerals.renderEditor(""))</script>')
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        pagefile = Path(temp)/'minerals.html'
        pagefile.write_text(html, encoding='utf8')
        browser = pw.chromium.launch(channel='msedge')
        page = browser.new_page(viewport={'width':390,'height':900})
        page.goto(pagefile.as_uri())
        page.get_by_label('Название').fill('Тестовый бюджет')
        page.get_by_label('Порода', exact=True).select_option('malachite')
        page.get_by_label('Материал').select_option('slate')
        page.get_by_label('Отправитель содержит').fill('author')
        page.get_by_label('Любое из слов').fill('budget')
        page.get_by_label('С даты', exact=True).fill('2026-04-01')
        page.get_by_label('По дату').fill('2026-04-30')
        page.get_by_label('Описание темы').fill('Планирование расходов')
        page.get_by_label('Запрос для агента').fill('Объединить согласования')
        page.get_by_role('button', name='Применить', exact=True).click()
        ids = page.evaluate('Minerals.idsFor(0)')
        assert len(ids)==3 and set(ids[:2])=={'detonators','knowledge'}
        assert page.evaluate('Minerals.matches(0,6) && Minerals.primary(0)===4')
        assert page.evaluate('state.filter=6; letter(0).primary===6')
        page.screenshot(path=str(OUT/'editor.png'), full_page=True)
        with page.expect_download() as downloading:
            page.get_by_role('button', name='Сохранить JSON').click()
        exported = Path(temp)/'profile.json'
        downloading.value.save_as(str(exported))
        profile=json.loads(exported.read_text('utf8'))['profile']
        group=profile['groups'][-1]
        assert group['material']=='slate' and group['color'].lower()=='#5dad91'
        assert group['description']=='Планирование расходов' and profile['request']=='Объединить согласования'
        page.reload()
        assert page.evaluate('Minerals.idsFor(0)')==ids
        group['name']='После импорта'
        exported.write_text(json.dumps(profile),encoding='utf8')
        page.locator('input[type=file]').set_input_files(exported)
        page.get_by_role('status').get_by_text('Настройки загружены').wait_for()
        assert page.evaluate('Minerals.groups().at(-1).name')=='После импорта'
        assert page.evaluate('state.private=true;Minerals.privacyChanged(); Minerals.profile()===null && Minerals.groups().length===5 && Minerals.idsFor(0).length===1')
        updated = dict(data, profile={'request':'Новый запрос агента','groups':[]})
        pagefile.write_text(html.replace(json.dumps(data),json.dumps(updated)),encoding='utf8')
        page.reload()
        assert page.evaluate('Minerals.profile().request')=='Новый запрос агента'
        assert page.evaluate('Minerals.groups().length')==5
        browser.close()
    (OUT/'checks.json').write_text(json.dumps({'invocation':'python tests/v7_minerals.py',
        'surface':'Edge browser, standalone mineral module and archive model, synthetic record',
        'pass':['create','sender + word + inclusive date rule','agent + builtin + custom memberships',
                'selected group color index','request and material JSON export','reload','JSON import','privacy toggle','new agent profile overrides stale local changes'],
        'screenshot':'editor.png'}, indent=2),encoding='utf8')


if __name__=='__main__':
    run()
