"""Cover template layout, localized text, and ID-addressed review and edits."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import card_studio as studio
import card_templates as templates
from card_text import fallback_glyphs, metrics_for, missing_glyphs
from test_card_studio import design, element


def overlaps(a, b):
    return (a['x'] < b['x'] + b['w'] and b['x'] < a['x'] + a['w'] and
            a['y'] < b['y'] + b['h'] and b['y'] < a['y'] + a['h'])


class DesignSystemTests(unittest.TestCase):
    def setUp(self):
        self.catalog = studio.read_json(templates.CATALOG)

    def test_font_lookup_keeps_native_recommendations_and_portable_rendering_distinct(self):
        result = templates.find_card_fonts(language='japanese', style='serif', use='body')
        self.assertIn('ext.google.shippori-mincho.v1', {row['family'] for row in result['fonts']})
        with tempfile.TemporaryDirectory() as cache, patch.dict(os.environ, {'KIRAIFY_FONT_CACHE': cache}):
            result = templates.find_card_fonts(portable=True)
        self.assertEqual({row['family'] for row in result['fonts']}, {'Noto Sans SC', 'Noto Serif SC', 'ChillRoundF'})
        self.assertFalse(templates.find_card_fonts('ark-pixel-12px-sc')['fonts'])

    def test_character_catalog_compiles_exact_static_role_colors(self):
        entries = templates.character_palettes()
        self.assertEqual([row['id'] for row in entries], [f'P{i:03}' for i in range(1, 101)])
        app_catalog = templates.ROOT.parents[2] / 'backend/code/assets/kiraify-character-palettes.json'
        if app_catalog.is_file():
            self.assertEqual(app_catalog.read_bytes(), templates.CHARACTER_CATALOG.read_bytes())
        card, report = templates.instantiate(self.catalog, 'polaroid', {'name': 'Ayla'}, 'P032')
        self.assertEqual(report['palette'], 'P032')
        self.assertEqual(card['front']['backgroundColor'], 0xFFFAF8FF)
        self.assertEqual(card['back']['backgroundColor'], 0xFF8BBBE8)
        name = next(layer for layer in card['front']['elements'] if layer.get('binding') == 'name')
        self.assertEqual(name['style']['color'], 0xFF302642)

    def test_catalog_compiles_with_each_palette_and_omits_empty_slots(self):
        for name in self.catalog['templates']:
            for palette in self.catalog['palettes']:
                with self.subTest(template=name, palette=palette):
                    profile = {'name': '月白  Yuki', 'description': '  ', 'avatar': None}
                    data, report = templates.instantiate(self.catalog, name, profile, palette)
                    self.assertTrue(studio.validate(data)['ok'])
                    self.assertTrue(report['fitPassed'])
                    self.assertEqual((data, report), templates.instantiate(self.catalog, name, profile, palette))
                    for side, expected in (('front', 'front_name'), ('back', 'back_signature')):
                        slots = [e for e in data[side]['elements'] if 'binding' in e]
                        self.assertEqual([(e['id'], e['binding']) for e in slots], [(expected, 'name')])
                        self.assertNotIn('fallback', slots[0])

    def test_portrait_expands_before_shrinking_and_keeps_element_ids(self):
        profile = {'name': '月白', 'avatar': 'assets/portrait.png'}
        short, short_report = templates.instantiate(self.catalog, 'polaroid', profile)
        long, long_report = templates.instantiate(self.catalog, 'polaroid', {**profile, 'name': '星际观测记录员月白'})
        self.assertEqual(short_report['faces']['front']['layout'], 'compact')
        self.assertEqual(long_report['faces']['front']['layout'], 'expanded')
        short_layers = {e['id']: e for e in short['front']['elements']}
        long_layers = {e['id']: e for e in long['front']['elements']}
        self.assertEqual(short_layers.keys(), long_layers.keys())
        self.assertGreater(short_layers['front_image']['h'], long_layers['front_image']['h'])
        self.assertEqual(short_layers['front_name']['style']['fontSize'], long_layers['front_name']['style']['fontSize'])
        self.assertEqual(long_layers['front_name']['style']['maxLines'], 2)

    def test_every_preset_keeps_text_clear_of_artwork_on_both_faces(self):
        """The gate profile carries no avatar, so the image branch needs its own check."""
        from PIL import Image
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            art = folder / 'portrait.png'
            Image.new('RGB', (240, 360), '#6078a0').save(art)
            profile = {'name': '月白', 'title': '推活 / 制作人', 'company': '乌梅饭团同好会',
                       'description': '欢迎同好交换截图和场照。', 'avatar': str(art),
                       'frontImageUrl': str(art), 'backImageUrl': str(art)}
            for name in self.catalog['templates']:
                with self.subTest(template=name):
                    data, report = templates.instantiate(self.catalog, name, profile, 'paper')
                    self.assertTrue(studio.validate(data)['ok'])
                    for side in ('front', 'back'):
                        for slot in report['faces'][side]['slots']:
                            self.assertTrue(slot['fits'],
                                            f'{side}.{slot["elementId"]} overflows its frame')
                        images = [e for e in data[side]['elements'] if e['type'] == 'image']
                        texts = [e for e in data[side]['elements'] if e['type'] == 'text']
                        for text in texts:
                            for image in images:
                                self.assertFalse(overlaps(text, image),
                                                 f'{side}.{text["id"]} overlaps {image["id"]}')

    def test_mixed_presets_keep_both_faces_and_use_one_palette(self):
        profile = {'name': '月白', 'avatar': 'avatar.png', 'frontImageUrl': 'standee.png',
                   'backImageUrl': 'reverse.png', 'description': '星の記憶'}
        data, fit = templates.instantiate(self.catalog, 'hero-left', profile, 'paper',
                                          back_template_id='ticket')
        hero, _ = templates.instantiate(self.catalog, 'hero-left', profile, 'paper')
        ticket, _ = templates.instantiate(self.catalog, 'ticket', profile, 'paper')
        self.assertEqual(data['front'], hero['front'])
        self.assertEqual(data['back'], ticket['back'])
        self.assertEqual(fit['backTemplate'], 'ticket')
        portrait = next(e for e in data['front']['elements'] if e['type'] == 'image')
        self.assertEqual(portrait['binding'], 'frontImageUrl')
        self.assertEqual(portrait['style']['fit'], 'contain')
        with self.assertRaisesRegex(ValueError, 'same canvas'):
            templates.instantiate(self.catalog, 'hero-left', profile, back_template_id='portrait-frame')

    def test_split_title_and_secondary_text_stay_in_separate_zones(self):
        profile = {'name': '星际观测计划资料馆记录员', 'title': '活动配布', 'company': '银河读书会',
                   'avatar': 'character.png'}
        data, report = templates.instantiate(self.catalog, 'split-poster', profile, 'midnight')
        self.assertTrue(report['fitPassed'])
        layers = {e['id']: e for e in data['front']['elements']}
        self.assertLessEqual(layers['front_name']['y'] + layers['front_name']['h'], layers['front_image']['y'])
        self.assertLess(layers['front_image']['x'] + layers['front_image']['w'], layers['front_title']['x'])
        self.assertEqual(layers['front_name']['style']['maxLines'], 2)

    def test_vertical_title_reports_columns_and_renders_without_clipping(self):
        profile = {'name': '星河观测纪念档案', 'title': '观星社'}
        data, report = templates.instantiate(self.catalog, 'vertical-caption', profile, 'midnight')
        self.assertTrue(report['fitPassed'])
        title = next(e for e in data['front']['elements'] if e['id'] == 'front_name')
        slot = next(s for s in report['faces']['front']['slots'] if s['elementId'] == 'front_name')
        self.assertEqual(title['style']['writingMode'], 'vertical')
        self.assertEqual(title['style']['columnLength'], slot['charactersPerColumn'])
        self.assertEqual(slot['requiredLines'], 2)
        findings = []
        studio.render_scene(data['front'], profile, Path('.'), 340, [], findings)
        self.assertEqual(findings, [])

    def test_ticket_keeps_picture_frame_above_optional_qr(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            Image.new('RGB', (90, 80), '#b783bb').save(path / 'reverse.png')
            profile = {'name': '月白', 'backImageUrl': 'reverse.png', 'shareUrl': 'https://example.org/moon'}
            plain, _ = templates.instantiate(self.catalog, 'ticket', profile, 'paper', path)
            data, report = templates.instantiate(self.catalog, 'ticket', profile, 'paper', path, qr=True)
            self.assertTrue(report['ok'])
            self.assertEqual(data['front'], plain['front'])
            art = next(e for e in data['back']['elements'] if e['id'] == 'back_image')
            old_art = next(e for e in plain['back']['elements'] if e['id'] == 'back_image')
            self.assertEqual(art, old_art)
            qr = next(e for e in data['back']['elements'] if e['id'] == 'back_qr')
            self.assertGreaterEqual(qr['y'], art['y'] + art['h'])

    def test_fit_floor_preserves_full_bound_content_and_reports_overflow(self):
        value = '星' * 86
        profile = {'name': value, 'avatar': 'portrait.png'}
        data, report = templates.instantiate(self.catalog, 'polaroid', profile)
        slot = report['faces']['front']['slots'][0]
        self.assertFalse(report['fitPassed'])
        self.assertFalse(slot['fits'])
        self.assertEqual(slot['fontSize'], self.catalog['typography']['display']['minSize'])
        layer = next(e for e in data['front']['elements'] if e['id'] == 'front_name')
        self.assertEqual(studio.resolve(layer, profile), value)

    def test_mixed_text_wrap_and_font_fallback(self):
        family = 'Noto Serif SC'
        value = '星の記憶 cafe\u0301 🌙'
        self.assertEqual(fallback_glyphs(value, family), ['記', '憶'])
        self.assertEqual(missing_glyphs(value, family), ['🌙'])
        metrics = metrics_for({'fontFamily': family, 'fontSize': 20}, 2)
        text = '旅人 Moonlit 記憶、またね。'
        lines = metrics.wrap(text, metrics.width('旅人 Moonl'))
        self.assertIn('Moonlit', ' '.join(lines).split())
        self.assertFalse(any(line.startswith('、') for line in lines))
        self.assertTrue(any(font is metrics.fallback for font, _ in metrics.runs(text)))

    def test_template_line_breaks_survive_export_at_different_widths(self):
        profile = {'name': '星月 Yuki', 'description': '把星光夹在书页之间，留给下一位打开它的人。\n星の記憶を、一枚ずつ。'}
        data, fit = templates.instantiate(self.catalog, 'polaroid', profile)
        self.assertEqual(fit['faces']['back']['slots'][0]['requiredLines'], 3)
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            studio.write_json(folder / 'design.json', data)
            for width in (340, 680, 1360):
                with self.subTest(width=width):
                    result = studio.render(folder / 'design.json', folder / str(width), profile, width)
                    self.assertEqual(result['items'][0]['layoutReview']['findings'], [])

    def test_review_names_overlapping_layers_and_structured_text_problems(self):
        text = element('name', 'text', fallback='长昵称 Moon🌙 long line', zIndex=1)
        text['style'] = {'color': 0xffeeeeee, 'fontSize': 20}
        cover = element('cover', zIndex=2)
        data = design([text])
        data['front']['elements'].append(cover)
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            studio.write_json(folder / 'design.json', data)
            result = studio.render(folder / 'design.json', folder / 'out', width=340)
        findings = result['items'][0]['layoutReview']['findings']
        by_code = {f['code']: f for f in findings if f['face'] == 'front' and f['elementId'] == 'name'}
        self.assertGreater(by_code['text_overflow']['requiredLines'], 1)
        self.assertEqual(by_code['missing_glyphs']['characters'], ['🌙'])
        self.assertEqual(by_code['content_overlap']['relatedElementId'], 'cover')
        self.assertGreater(by_code['content_overlap']['coveredFraction'], .95)
        self.assertLess(by_code['low_contrast']['contrastRatio'], 4.5)
        self.assertFalse(any(f['code'] == 'content_overlap' for f in findings if f['face'] == 'back'))

    def test_proportional_rhythm_scales_the_gap_with_the_type_size(self):
        catalog = studio.read_json(templates.CATALOG)
        template = json.loads(json.dumps(catalog['templates']['ticket']))
        template['rhythm'] = 'proportional'
        template['front']['slots'][0]['role'] = 'heavyTitle'
        template['front']['slots'][2]['role'] = 'micro'
        catalog['templates']['rhythm-probe'] = template
        profile = {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'}
        data, report = templates.instantiate(catalog, 'rhythm-probe', profile)
        layers = {e['id']: e for e in data['front']['elements']}
        headline_gap = layers['front_title']['y'] - (layers['front_name']['y'] + layers['front_name']['h'])
        label_gap = layers['front_company']['y'] - (layers['front_title']['y'] + layers['front_title']['h'])
        self.assertGreater(headline_gap, label_gap)
        self.assertEqual(report['faces']['front']['rhythm'], 'proportional')

    def test_fixed_rhythm_keeps_one_flat_gap_between_blocks(self):
        catalog = studio.read_json(templates.CATALOG)
        template = json.loads(json.dumps(catalog['templates']['ticket']))
        template['front']['slots'][0]['role'] = 'heavyTitle'
        template['front']['slots'][2]['role'] = 'micro'
        catalog['templates']['rhythm-probe'] = template
        profile = {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'}
        data, report = templates.instantiate(catalog, 'rhythm-probe', profile)
        layers = {e['id']: e for e in data['front']['elements']}
        headline_gap = layers['front_title']['y'] - (layers['front_name']['y'] + layers['front_name']['h'])
        label_gap = layers['front_company']['y'] - (layers['front_title']['y'] + layers['front_title']['h'])
        self.assertEqual(headline_gap, label_gap)
        self.assertEqual(report['faces']['front']['rhythm'], 'fixed')

    def test_rhythm_override_replaces_the_preset_default(self):
        catalog = studio.read_json(templates.CATALOG)
        template = json.loads(json.dumps(catalog['templates']['ticket']))
        template['rhythm'] = 'proportional'
        catalog['templates']['rhythm-probe'] = template
        profile = {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'}
        _, report = templates.instantiate(catalog, 'rhythm-probe', profile, rhythm='fixed')
        self.assertEqual(report['faces']['front']['rhythm'], 'fixed')
        _, report = templates.instantiate(catalog, 'rhythm-probe', profile, rhythm='proportional')
        self.assertEqual(report['faces']['front']['rhythm'], 'proportional')
        with self.assertRaisesRegex(ValueError, 'fixed or proportional'):
            templates.instantiate(catalog, 'rhythm-probe', profile, rhythm='loose')

    def test_face_align_applies_to_every_slot_that_does_not_declare_one(self):
        catalog = studio.read_json(templates.CATALOG)
        template = json.loads(json.dumps(catalog['templates']['folio']))
        template['front']['align'] = 'center'
        catalog['templates']['align-probe'] = template
        data, _ = templates.instantiate(catalog, 'align-probe',
                                        {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'})
        texts = [e for e in data['front']['elements'] if e['type'] == 'text']
        self.assertTrue(texts)
        self.assertTrue(all(t['style'].get('align') == 'center' for t in texts))

    def test_slot_align_still_wins_over_the_face_default(self):
        catalog = studio.read_json(templates.CATALOG)
        template = json.loads(json.dumps(catalog['templates']['ticket']))
        template['front']['align'] = 'center'
        catalog['templates']['align-probe'] = template
        data, _ = templates.instantiate(catalog, 'align-probe',
                                        {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'})
        texts = [e for e in data['front']['elements'] if e['type'] == 'text']
        self.assertTrue(texts)
        self.assertTrue(all(t['style'].get('align') == 'left' for t in texts))

    def test_new_type_scale_roles_compile_and_stay_inside_the_style_contract(self):
        catalog = studio.read_json(templates.CATALOG)
        for role in ('heavyTitle', 'heavyDisplay', 'kicker', 'numeral', 'caption', 'micro'):
            with self.subTest(role=role):
                spec = catalog['typography'][role]
                self.assertIn(spec['fontFamily'], ('Noto Sans SC', 'Noto Serif SC'))
                self.assertLessEqual(spec['minSize'], spec['fontSize'])
                self.assertNotIn('minSize', studio.STYLE_KEYS['text'])
        template = json.loads(json.dumps(catalog['templates']['ticket']))
        template['front']['slots'][1]['role'] = 'kicker'
        template['front']['slots'][2]['role'] = 'micro'
        catalog['templates']['scale-probe'] = template
        data, report = templates.instantiate(catalog, 'scale-probe',
                                            {'name': '月白', 'title': '推活', 'company': '乌梅饭团同好会'})
        self.assertTrue(report['fitPassed'])
        self.assertTrue(studio.validate(data)['ok'])
        kicker = next(e for e in data['front']['elements'] if e['id'] == 'front_title')
        self.assertEqual(kicker['style']['letterSpacing'], 1.0)

    def test_patch_touches_only_the_named_face_and_merges_style(self):
        data, _ = templates.instantiate(self.catalog, 'folio', {'name': '藍色旅人', 'description': '原来的题词'})
        previous = next(e for e in data['back']['elements'] if e['id'] == 'back_description')
        delta = [{'face': 'back', 'id': 'back_description', 'set': {
            'binding': None, 'fallback': '新的题词', 'style': {'fontSize': 14},
        }}]
        revised = studio.patch_elements(data, delta)
        changed = next(e for e in revised['back']['elements'] if e['id'] == 'back_description')
        self.assertEqual(data['front'], revised['front'])
        self.assertEqual(previous['binding'], 'description')
        self.assertEqual(studio.resolve(changed, {'description': '旧资料'}), '新的题词')
        self.assertEqual(changed['style'], {**previous['style'], 'fontSize': 14})
        self.assertEqual([e['id'] for e in data['back']['elements']], [e['id'] for e in revised['back']['elements']])
        with self.assertRaisesRegex(ValueError, 'Unknown element'):
            studio.patch_elements(data, delta + [{'face': 'back', 'id': 'other', 'set': {'x': 5}}])


if __name__ == '__main__':
    unittest.main()
