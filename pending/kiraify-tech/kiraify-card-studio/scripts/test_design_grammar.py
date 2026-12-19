"""Behavioral regression tests for the executable design grammars."""
import tempfile
import unittest
from argparse import ArgumentParser
from pathlib import Path

import card_studio as studio
from card_layout import alignment_anchor, arrange_design, bounds
from card_qr import mobile_scan_failures
from design_ir import compile_design, review_rules
from grammar_engine import GRAMMAR, add_commands, load_style, run_command
from PIL import Image, ImageDraw


class GrammarTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.parser = ArgumentParser()
        add_commands(self.parser.add_subparsers(dest='command'))
        # An asymmetrical, waist-cropped image with transparent padding on
        # all sides. The right edge and bottom must survive asset preparation.
        im = Image.new('RGBA', (240, 320))
        draw = ImageDraw.Draw(im)
        draw.ellipse((130, 68, 190, 128), fill='#bdb1cf')
        draw.rectangle((116, 119, 204, 228), fill='#6d79ae')
        im.save(self.root/'hero.png')
        im.transpose(Image.Transpose.FLIP_LEFT_RIGHT).save(self.root/'partner.png')
        self.profile = {'name': '遥', 'title': '星与光', 'description': '次のライブで会いましょう。', 'frontImageUrl': 'hero.png'}

    def make(self, folder, *flags, profile=None):
        studio.write_json(self.root/'profile.json', self.profile if profile is None else profile)
        dest = self.root/folder
        args = self.parser.parse_args(['compose', '--profile', str(self.root/'profile.json'), '--out', str(dest), *flags])
        run_command(args)
        return tuple(studio.read_json(dest/file) for file in ('design.json', 'design-ir.json', 'profile.json', 'fit-report.json'))

    def test_every_style_compiles_and_has_reviewed_editable_faces(self):
        surfaces = set()
        style_files = list((GRAMMAR/'styles').glob('*.json'))
        for file in style_files:
            style = file.stem
            flags = ['--partner', 'partner.png'] if style == 'dual_character' else []
            with self.subTest(style=style):
                card, ir, profile, report = self.make(style, '--style', style, '--density', 'rich', *flags)
                self.assertEqual(compile_design(ir), card)
                self.assertTrue(studio.validate(card)['ok'])
                self.assertNotIn('semanticRole', card['front']['elements'][0])
                self.assertEqual(ir['theme']['paletteSource'], 'subject')
                self.assertEqual(ir['theme']['colorTreatment'], 'style_and_subject')
                surfaces.add((card['front']['backgroundColor'], card['back']['backgroundColor']))
                picked = next(c for c in report['candidates']['front'] if c.get('selected'))
                metrics = picked['compositionReview']
                self.assertGreater(metrics['subjectCoverage'], 0)
                self.assertGreater(metrics['readingRoom'], 0)
                self.assertEqual(metrics, ir['faces']['front']['compositionReview'])
                self.assertEqual(ir['subjects']['hero']['alphaCrop'], [116,68,205,229])
                with Image.open(self.root/style/profile['frontImageUrl']) as im:
                    self.assertEqual(im.size, (89,161))
                for side in ('front', 'back'):
                    groups = {g['id'] for g in ir['faces'][side]['groups']}
                    self.assertIn(ir['theme']['motif'], groups)
                    self.assertEqual(sum(bool(c.get('selected')) for c in report['candidates'][side]), 1)
                if style == 'dual_character':
                    images = [e for e in card['front']['elements'] if e['type'] == 'image']
                    self.assertEqual(len(images), 2)
                    self.assertLessEqual(images[0]['x']+images[0]['w'], images[1]['x'])
                    self.assertNotEqual(images[0]['fallback'], images[1]['fallback'])
                review = studio.read_json(self.root/style/'output/render-report.json')['items'][0]
                self.assertEqual(review['layoutReview']['findings'], [])
                self.assertTrue(all(Path(p).is_file() for p in review['files'].values()))
        self.assertEqual(len(surfaces), len(style_files))

    def test_solver_handles_long_mixed_text_and_preserves_all_front_and_back_values(self):
        profile = dict(self.profile, name='星灯观测记录员・月白はるか Haruka', title='映像と文字',
                       description='ライブの余韻を、紙の上に。欢迎交换场照与手写歌单。'*3,
                       email='haruka@example.org', socialLinks=[{'displayName':'作品', 'identifier':'haruka_42'}])
        card, ir, rendered, _ = self.make('mixed', '--orientation', 'portrait', '--character-name', '白夜ノア', profile=profile)
        back = [studio.resolve(e, rendered) for e in card['back']['elements'] if e['type'] == 'text']
        for value in (profile[k] for k in ('name','title','description','email')):
            self.assertIn(value, back)
        self.assertTrue({'白夜ノア','作品','haruka_42'}.issubset(back))
        description = next(e for e in card['back']['elements'] if e.get('binding') == 'description')
        self.assertEqual(description['style']['fontFamily'], 'ChillRoundF')
        self.assertEqual(card['front']['canvasHeight'], 340)
        self.assertEqual(ir['theme']['typography'], 'poster')

    def test_compact_qr_decodes_the_actual_payload_from_full_card(self):
        profile = dict(self.profile, shareUrl='https://example.org/oshi')
        card, ir, profile, report = self.make('scan', '--qr', '--character-name', 'AYLA', profile=profile)
        selected = next(r for r in report['candidates']['back'] if r.get('selected'))
        self.assertEqual(selected['qrScan'], 'passed')
        qr = next(e for e in card['back']['elements'] if e['type'] == 'qr')
        frame = studio.render_scene(card['back'], profile, self.root/'scan', 340, [])
        self.assertEqual(mobile_scan_failures([frame], [(qr['id'],profile['shareUrl'],bounds(qr))], 1), set())
        captions = [e for e in card['front']['elements'] if e['id'] == 'front_character']
        self.assertEqual(captions[0]['fallback'], 'AYLA')

    def test_pinned_layout_and_per_primitive_parameters_change_the_painted_layers(self):
        grammar = load_style('hero_typography')
        grammar['decoration']['parameters'] = {'index_bars': {'count': 2}, 'oversized_name': {'opacity': .6}}
        file = self.root/'custom.json'
        studio.write_json(file, grammar)
        card, ir, _, _ = self.make('left', '--grammar', str(file), '--density', 'rich', '--composition', 'left_anchor')
        image = next(e for e in card['front']['elements'] if e['type'] == 'image')
        self.assertAlmostEqual(image['y']+image['h'], card['front']['canvasHeight'])
        self.assertEqual(sum('index_bars' in e['id'] for e in card['front']['elements']), 2)
        self.assertAlmostEqual(next(e for e in card['front']['elements'] if 'oversized_name' in e['id'])['opacity'], .3)
        right, _, _, _ = self.make('right', '--composition', 'right_anchor', '--density', 'sparse',
                                    '--subject-scale', '.85', '--palette', 'P032', '--typography', 'compact')
        other = next(e for e in right['front']['elements'] if e['type'] == 'image')
        self.assertGreater(other['x'], image['x'])
        self.assertLess(other['h'], image['h'])
        self.assertFalse(any('index_bars' in e['id'] for e in right['front']['elements']))
        self.assertEqual(right['front']['backgroundColor'], 0xfffaf8ff)

    def test_auto_color_uses_each_subject_without_overwriting_explicit_colors(self):
        from card_review import luminance
        from grammar_engine import theme_for
        modules = studio.read_json(GRAMMAR/'modules.json')
        visuals = studio.read_json(GRAMMAR/'visuals.json')
        duet = load_style('dual_character')
        red = {'analysis': {'color': (177, 61, 112)}}
        blue = {'analysis': {'color': (43, 102, 204)}}
        green = {'analysis': {'color': (35, 168, 94)}}
        first = theme_for(duet, modules, {'hero': red, 'partner': blue}, 'auto', visuals[duet['id']])
        second = theme_for(duet, modules, {'hero': red, 'partner': green}, 'auto', visuals[duet['id']])
        self.assertEqual(first['colors']['panel'], second['colors']['panel'])
        self.assertNotEqual(first['colors']['otherPanel'], second['colors']['otherPanel'])
        stage = load_style('idol_stage')
        theme = theme_for(stage, modules, {'hero': red}, 'auto', visuals[stage['id']])
        self.assertLess(luminance(studio.rgba(theme['colors']['background'])), .05)
        locked = theme_for(stage, modules, {'hero': red}, 'P032', visuals[stage['id']])
        self.assertEqual(locked['colors']['background'], 0xfffaf8ff)
        self.assertEqual(locked['colorTreatment'], 'catalog')

    def test_semantic_review_allows_backdrop_type_but_flags_a_foreground_cover(self):
        card, ir, profile, _ = self.make('review', '--composition', 'center_stage')
        rules = review_rules(card, ir)
        self.assertTrue(rules['front']['decorativeText'])
        front = card['front']
        arranged, _ = arrange_design(card, profile, self.root/'review', rules, sides=('front',))
        underlay = rules['front']['decorativeText'][0]
        self.assertEqual(next(e for e in front['elements'] if e['id'] == underlay),
                         next(e for e in arranged['front']['elements'] if e['id'] == underlay))
        name = next(e for e in front['elements'] if e.get('binding') == 'name')
        front['elements'].append({**name, 'id': 'cover', 'type': 'shape', 'zIndex': 100, 'style': {'color': 0xff000000}})
        findings = []
        studio.render_scene(front, profile, self.root/'review', 340, [], findings, rules['front'])
        self.assertTrue(any(f['code'] == 'content_overlap' and f['elementId'] == name['id'] for f in findings))

    def test_waist_cut_anchors_the_visible_edge_even_with_faint_source_padding(self):
        source = self.root/'hero.png'
        with Image.open(source) as art:
            art.putpixel((239, 319), (255, 0, 0, 3))
            art.save(source)
        card, ir, profile, _ = self.make('waist', '--style', 'japanese_editorial',
                                         '--composition', 'panoramic_header')
        self.assertEqual(ir['subjects']['hero']['alphaCrop'], [116, 68, 205, 229])
        self.assertTrue(ir['subjects']['hero']['bottomCut'])
        source_framing = ir['subjects']['hero']['sourceFraming']
        self.assertEqual(source_framing['probableCutEdges'], ['bottom'])
        self.assertEqual(source_framing['sourceFrameEdges'], [])
        front = card['front']
        art = next(e for e in front['elements'] if e['id'] == 'front_hero')
        self.assertAlmostEqual(art['y']+art['h'], front['canvasHeight'])
        self.assertLess(next(e['y'] for e in front['elements'] if e.get('binding') == 'name'), art['y'])
        art['y'] -= 6
        rules = review_rules(card, ir)
        findings = []
        studio.render_scene(front, profile, self.root/'waist', 340, [], findings, rules['front'])
        self.assertIn('subject_not_bottom', {finding['code'] for finding in findings})
        fixed, arranged = arrange_design(card, profile, self.root/'waist', rules, sides=('front',))
        self.assertTrue(arranged['ok'], arranged)
        fixed_art = next(e for e in fixed['front']['elements'] if e['id'] == art['id'])
        self.assertAlmostEqual(fixed_art['y']+fixed_art['h'], front['canvasHeight'])
        self.assertEqual(fixed['back'], card['back'])
        normal, _, _, _ = self.make('frame', '--style', 'japanese_editorial', '--composition', 'panoramic_header',
                                    '--subject-anchor', 'frame')
        normal_art = next(e for e in normal['front']['elements'] if e['id'] == art['id'])
        self.assertGreater(normal['front']['canvasHeight']-normal_art['y']-normal_art['h'], 20)

    def test_crop_and_translucent_overprint_fail_the_same_mobile_review(self):
        card, ir, profile, _ = self.make('strict', '--style', 'japanese_editorial', '--composition', 'offset_column')
        source = self.root/'strict'
        front = card['front']
        name = next(e for e in front['elements'] if e.get('binding') == 'name')
        for i in range(3):
            front['elements'].append({'id': f'glaze_{i}', 'x': name['x'], 'y': name['y'], 'w': name['w'], 'h': name['h'],
                                      'type': 'shape', 'zIndex': 100+i, 'opacity': .12, 'style': {'color': 0xffffffff}})
        hero = next(e for e in front['elements'] if e['type'] == 'image')
        hero['h'] *= .5
        hero['style'].update(fit='cover', cropAlignY=1)
        studio.write_json(source/'edited.json', card)
        result = studio.render(source/'edited.json', source/'audit', profile, 340,
                               rules={'front': {'regions': {hero['id']: [[.15, .04, .65, .24]]}}},
                               ir=ir, strict=True)
        issues = {finding['code'] for finding in result['items'][0]['layoutReview']['findings']}
        self.assertFalse(result['ok'])
        self.assertTrue({'face_clipped', 'subject_clipped', 'content_overlap'}.issubset(issues), issues)
        self.assertTrue((source/'audit/render-report.json').is_file())

    def test_wide_waist_cut_uses_the_width_of_a_portrait_card(self):
        art = Image.new('RGBA', (280, 190))
        draw = ImageDraw.Draw(art)
        draw.ellipse((89, 25, 171, 101), fill='#bdb1cf')
        draw.rectangle((30, 91, 250, 149), fill='#6d79ae')
        art.save(self.root/'wide.png')
        card, _, _, _ = self.make('wide', '--style', 'japanese_editorial', '--composition', 'offset_column',
                                  '--orientation', 'portrait',
                                  profile=dict(self.profile, name='白夜ノア', frontImageUrl='wide.png'))
        front = card['front']
        person = next(e for e in front['elements'] if e['id'] == 'front_hero')
        name = next(e for e in front['elements'] if e['id'] == 'front_name')
        self.assertGreater(person['w'], front['canvasWidth']*.65)
        self.assertAlmostEqual(person['y']+person['h'], front['canvasHeight'])
        self.assertEqual(name['style']['maxLines'], 1)

    def test_source_edge_warnings_are_separate_from_card_crop(self):
        art = Image.new('RGBA', (150, 160))
        draw = ImageDraw.Draw(art)
        draw.polygon([(60,0),(124,0),(135,22),(149,30),(149,79),(120,115),(62,139),(22,101)], fill='#775aa4')
        art.save(self.root/'already-cropped.png')
        profile = dict(self.profile, frontImageUrl='already-cropped.png')
        _, ir, _, report = self.make('allowed', '--style', 'japanese_editorial', profile=profile)
        framing = report['sourceFraming']['hero']
        self.assertEqual(framing['sourceFile'], 'already-cropped.png')
        self.assertEqual(framing['sourceFrameEdges'], ['top', 'right'])
        self.assertEqual(ir['subjects']['hero']['sourceFraming']['probableCutEdges'], ['top', 'right'])
        preview = studio.read_json(self.root/'allowed/output/render-report.json')
        self.assertEqual(preview['items'][0]['layoutReview']['findings'], [])
        with self.assertRaisesRegex(ValueError, 'already-cropped.png may already be cropped at top, right'):
            self.make('blocked', '--reject-source-cuts', profile=profile)
        self.assertFalse((self.root/'blocked').exists())
        rectangular = Image.new('RGBA', (150, 160))
        ImageDraw.Draw(rectangular).rectangle((30, 30, 149, 119), fill='#775aa4')
        rectangular.save(self.root/'rectangular.png')
        with self.assertRaisesRegex(ValueError, 'rectangular.png may already be cropped at right, bottom'):
            self.make('blocked', '--reject-source-cuts', profile=dict(profile, frontImageUrl='rectangular.png'))

    def test_column_baseline_survives_a_local_layout_edit(self):
        data = dict(self.profile, company='星灯同好社', email='contact@example.org')
        card, ir, profile, _ = self.make('columns', '--style', 'japanese_editorial',
                                         '--back-layout', 'two_columns', profile=data)
        source = self.root/'columns'
        baseline = ir['faces']['back']['alignments'][0]
        index = {e['id']:e for e in card['back']['elements']}
        first, second = (index[eid] for eid in baseline['ids'])
        self.assertAlmostEqual(alignment_anchor(first, 'baseline'), alignment_anchor(second, 'baseline'))
        for eid in baseline['stacks'][1]:
            index[eid]['y'] += 9
        rules = review_rules(card, ir)
        findings = []
        studio.render_scene(card['back'], profile, source, 340, [], findings, rules['back'])
        self.assertIn('alignment_drift', {f['code'] for f in findings})
        fixed, report = arrange_design(card, profile, source, rules, sides=('back',))
        self.assertTrue(report['ok'], report)
        index = {e['id']:e for e in fixed['back']['elements']}
        self.assertAlmostEqual(*(alignment_anchor(index[eid], 'baseline') for eid in baseline['ids']))

    def test_infeasible_requests_and_incompatible_recipes_leave_no_card(self):
        grammar = load_style('hero_typography')
        grammar['decoration']['optional'] = ['washi_tape']
        file = self.root/'invalid.json'
        studio.write_json(file, grammar)
        for flags, data, reason in [
            (['--grammar', str(file)], self.profile, 'required predecessors'),
            (['--style','dual_character'], self.profile, 'number of subjects'),
            (['--qr'], self.profile, 'qrValue'),
            ([], dict(self.profile, frontImageUrl='absent.png'), 'missing image'),
            ([], dict(self.profile, description='長文いっぱい。'*160), 'no valid layout')]:
            with self.subTest(reason=reason), self.assertRaisesRegex(ValueError, reason):
                self.make('failed', *flags, profile=data)
            self.assertFalse((self.root/'failed').exists())
