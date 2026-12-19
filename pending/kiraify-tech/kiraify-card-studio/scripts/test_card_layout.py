"""Exercise the automatic composition, keep-out regions and exported QR pixels."""
import math
import tempfile
import unittest
from pathlib import Path

from card_layout import align_layers, arrange_design, bounds, overlaps
from card_studio import element_layer, read_json, render_scene
from card_subject import analyze, automatic_crop, projected_regions
from card_templates import CATALOG, CHARACTER_CATALOG, instantiate
from card_text import TEXT_LAYOUT_SCALE, metrics_for
from PIL import Image, ImageDraw
from test_card_studio import design


def layer(eid, kind, x, y, w, h, **props):
    return dict(id=eid, type=kind, x=x, y=y, w=w, h=h, **props)


class LayoutTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.catalog = read_json(CATALOG)

    def artwork(self, side='left', size=(360, 150), transparent=True):
        im = Image.new('RGBA', size, (0, 0, 0, 0) if transparent else 'white')
        w,h = size
        x = w*.05 if side == 'left' else w*.64
        ImageDraw.Draw(im).ellipse((x, h*.08, x+w*.27, h*.92), fill='#a32b66')
        path = self.base / f'{side}-{w}-{transparent}.png'
        im.save(path)
        return path

    def test_text_moves_away_from_mirrored_subject_and_background(self):
        for side, transparent in [('left', True), ('right', False)]:
            image = self.artwork(side, transparent=transparent)
            text = layer('name', 'text', 25 if side=='left' else 232, 80, 83, 28,
                         fallback='Role', style={'fontSize': 20})
            data = design([text])
            data['front']['backgroundImageUrl'] = image.name
            data['front']['containBackground'] = True
            original = []
            render_scene(data['front'], {}, self.base, 680, [], original)
            self.assertIn('subject_overlap', {f['code'] for f in original})
            result, report = arrange_design(data, {}, self.base, sides=('front',))
            self.assertTrue(report['ok'], report)
            self.assertEqual(data['back'], result['back'])
            moved = result['front']['elements'][0]
            zones = report['faces']['front']['protectedSubjects']['$background']
            self.assertTrue(all(not overlaps(bounds(moved), box) for box in zones))
            self.assertEqual(result, arrange_design(result, {}, self.base, sides=('front',))[0])

    def test_one_translucent_pixel_in_quiet_zone_is_detected_then_moved(self):
        qr = layer('qr', 'qr', 50, 30, 116, 116, fallback='https://example.org/card', zIndex=1)
        geom = {}
        element_layer(qr, {}, self.base, 1, [], qr_geometry=geom)
        x = qr['x']+(qr['w']-geom['edge'])//2+1
        dot = layer('foil', 'shape', x, 88, 1, 1, style={'color': 0x10000000}, zIndex=2)
        data = design([qr, dot])
        findings = []
        render_scene(data['front'], {}, self.base, 340, [], findings)
        self.assertIn({'code': 'qr_quiet_zone_overlap', 'elementId':'qr','relatedElementId':'foil'}, findings)
        self.assertNotIn('content_overlap', {f['code'] for f in findings})
        repaired, report = arrange_design(data, {}, self.base)
        self.assertTrue(report['ok'], report)
        self.assertFalse(overlaps(*(bounds(e) for e in repaired['front']['elements'])))
        import cv2
        import numpy as np
        png = render_scene(repaired['front'], {}, self.base, 680, [])
        value, _, _ = cv2.QRCodeDetector().detectAndDecode(np.asarray(png.convert('L')))
        self.assertEqual(value, qr['fallback'])

    def test_qr_symbol_overlap_rotation_and_paint_order(self):
        qr = layer('q', 'qr', 90, 45, 98, 98, fallback='demo', rotation=25, zIndex=3)
        sticker = layer('s', 'shape', 135, 90, 5, 5, style={'color':0xff000000}, zIndex=4)
        for z, expected in [(4, True), (2, False)]:
            sticker['zIndex'] = z
            findings = []
            render_scene(design([qr, sticker])['front'], {}, self.base, 680, [], findings)
            self.assertEqual(any(f['code']=='qr_symbol_overlap' for f in findings), expected)

    def test_no_clear_space_is_reported_without_mutating_input(self):
        art = layer('art', 'image', 0, 0, 340, 214.4065420561, fallback=self.artwork().name,
                    style={'fit':'cover','shape':'rect'})
        text = layer('name', 'text', 50, 45, 160, 25, fallback='Name')
        data = design([art, text])
        rules = {'front': {'regions': {'art': [[0,0,1,1]]}}}
        _, report = arrange_design(data, {}, self.base, rules, ('front',))
        self.assertFalse(report['ok'])
        self.assertEqual(data['front']['elements'][1]['x'], 50)
        self.assertIn('no_clear_space', [f['code'] for f in report['faces']['front']['findings']])

    def test_legacy_qr_recovers_scan_size_and_contrast(self):
        import cv2
        import numpy as np
        url = 'https://example.org/share/ayla'
        e = layer('link', 'qr', 271, 137, 76, 76, fallback=url,
                  style={'padding': 80, 'color': 0x10eeeeee, 'backgroundColor': 0x00eeeeee})
        result, report = arrange_design(design([e]), {}, self.base, sides=('back',))
        self.assertTrue(report['ok'], report)
        qr = result['back']['elements'][0]
        self.assertGreater(qr['w'], e['w'])
        for width in (340, 680, 1360):
            png = render_scene(result['back'], {}, self.base, width, [])
            self.assertEqual(cv2.QRCodeDetector().detectAndDecode(np.asarray(png.convert('L')))[0], url)

    def test_freeform_reflows_a_changed_name_without_subjects(self):
        e = layer('name', 'text', 40, 30, 40, 16, binding='name', style={'fontSize': 17})
        p = {'name': 'Long name with several words'}
        result, report = arrange_design(design([e]), p, self.base, sides=('front',))
        self.assertTrue(report['ok'], report)
        fitted = result['front']['elements'][0]
        self.assertEqual(fitted['binding'], 'name')
        self.assertEqual(fitted['style']['fontSize'], 17)
        self.assertEqual(report['faces']['front']['findings'], [])

    def test_colours_rounding_and_all_four_quiet_corners_survive_export(self):
        from card_studio import rgba
        from PIL import ImageChops
        url = 'https://example.org/share/ayla'
        p = {'name': 'Ayla', 'shareUrl': url}
        style = {'color': 0xfff1e8ff, 'backgroundColor': 0xff372052, 'radius': 10, 'roundFactor': .85}
        doc, report = instantiate(self.catalog, 'folio', p, base=self.base, qr=True, qr_options=style)
        self.assertTrue(report['ok'], report)
        face = report['qrLayout']['faces']['back']
        self.assertEqual(face['qrScan']['status'], 'passed')
        qr = next(e for e in doc['back']['elements'] if e['type'] == 'qr')
        self.assertEqual({k:qr['style'][k] for k in style}, style)
        geo = {}
        tile = element_layer(qr, p, self.base, 4, [], qr_geometry=geo)
        self.assertEqual(tile.getpixel((0,0))[3], 0)
        offset = (tile.width-geo['edge'])//2
        for x in (offset, offset+geo['edge']-1):
            for y in (offset, offset+geo['edge']-1):
                self.assertEqual(tile.getpixel((x,y)), rgba(style['backgroundColor']))
        sharp = {**qr, 'style': {**qr['style'], 'roundFactor': 0}}
        squared = element_layer(sharp, p, self.base, 4, [])
        self.assertTrue(ImageChops.difference(tile.convert('RGB'), squared.convert('RGB')).getbbox())

    def test_compact_option_shrinks_oversized_legacy_code_and_preserves_binding(self):
        p = {'shareUrl':'https://example.org/share/ayla'}
        qr = layer('qr','qr',65,14,160,160, binding='shareUrl',
                   style={'color':0xff3e3154,'backgroundColor':0xffeee7f4,'radius':0})
        fixed, report = arrange_design(design([qr]), p, self.base, {'back':{'qrSize':'compact'}}, sides=('back',))
        self.assertTrue(report['ok'], report)
        result = fixed['back']['elements'][0]
        self.assertLess(result['w'], 110)
        self.assertEqual(result['binding'], 'shareUrl')
        self.assertEqual(result['style']['radius'],0)
        self.assertEqual(result['style']['color'],qr['style']['color'])

    def test_fitted_qr_uses_only_four_modules_at_each_edge(self):
        from card_qr import qr_matrix
        e = layer('qr', 'qr', 20, 20, 96, 96, binding='shareUrl',
                  style={'radius':0, 'fitQuietZone':True, 'padding':20})
        for value in ('short', 'https://example.org/share/longer-card-id'):
            fitted = {}
            element_layer(e, {'shareUrl':value}, self.base, 4, [], qr_geometry=fitted)
            self.assertEqual(fitted['edge'], 384)
            self.assertEqual(fitted['quiet'], round(4 * 384 / len(qr_matrix(value))))
            legacy = {**e, 'style': {**e['style'], 'fitQuietZone': False}}
            fixed = {}
            element_layer(legacy, {'shareUrl':value}, self.base, 4, [], qr_geometry=fixed)
            self.assertLess(fixed['edge'], fitted['edge'])

    def test_explicit_low_contrast_pair_reports_measured_ratio(self):
        with self.assertRaisesRegex(ValueError, 'contrast 1.00:1'):
            instantiate(self.catalog, 'folio', {'name':'Ayla','qrValue':'test'}, base=self.base, qr=True,
                        qr_options={'color':0xffccbbee,'backgroundColor':0xffccbbee})

    def test_qr_template_keeps_back_art_and_decodes_on_mobile(self):
        import cv2
        import numpy as np
        p = {'name':'Ayla', 'avatar':self.artwork().name, 'backImageUrl':self.artwork('right').name,
             'shareUrl':'https://example.org/share/ayla'}
        for key in ('folio', 'polaroid'):
            result, report = instantiate(self.catalog, key, p, base=self.base, qr=True)
            self.assertTrue(report['ok'], report)
            self.assertIn(report['faces']['back']['composition'], ('qr-column', 'qr-row'))
            issues = []
            png = render_scene(result['back'], p, self.base, 340, [], issues)
            self.assertFalse(issues, issues)
            gray = np.asarray(png.convert('L'))
            decoder = cv2.QRCodeDetector()
            self.assertTrue(any(decoder.detectAndDecode(frame)[0] == p['shareUrl'] for frame in (gray, 255-gray)))

    def test_qr_plate_modes_use_the_composited_backdrop(self):
        url = 'https://example.org/share/ayla'
        qr = layer('qr', 'qr', 86, 62, 100, 100, fallback=url, zIndex=1,
                   style={'color': 0xff261c30, 'backgroundColor': 0xfff6ecff, 'radius': 8})
        plain = design([qr])
        plain['back']['backgroundColor'] = 0xfff6ecff
        options = {'back': {'qrPlate': 'auto'}}
        result, report = arrange_design(plain, {}, self.base, options, sides=('back',))
        self.assertTrue(report['ok'], report)
        self.assertEqual(report['faces']['back']['qrPlate'], 'off')
        placed = result['back']['elements'][0]
        self.assertEqual(placed['style']['backgroundColor'], 0)
        tile = element_layer(placed, {}, self.base, 1, [])
        self.assertEqual(tile.getpixel((0, 0))[3], 0)
        self.assertEqual(render_scene(result['back'], {}, self.base, 340, []).getpixel((86, 62)),
                         (246, 236, 255, 255))

        plain['back']['elements'].insert(0, layer('stripe', 'shape', 83, 35, 30, 165,
                                                  style={'color': 0xffd6bedf}))
        result, report = arrange_design(plain, {}, self.base, options, sides=('back',))
        self.assertTrue(report['ok'], report)
        self.assertEqual(report['faces']['back']['qrPlate'], 'on')
        self.assertIn('qr_busy_background', report['faces']['back']['qrPlateFallback'])
        self.assertEqual(result['back']['elements'][-1]['style']['backgroundColor'], 0xfff6ecff)
        _, report = arrange_design(plain, {}, self.base, {'back': {'qrPlate': 'off'}}, sides=('back',))
        self.assertFalse(report['ok'], report)

    def test_unplated_qr_still_protects_the_quiet_zone(self):
        qr = layer('qr', 'qr', 50, 30, 100, 100, fallback='test', zIndex=1,
                   style={'fitQuietZone': True, 'backgroundColor': 0})
        stroke = layer('stroke', 'shape', 51, 77, 1, 1, zIndex=2, style={'color': 0x10000000})
        findings = []
        render_scene(design([qr, stroke])['front'], {}, self.base, 340, [], findings)
        self.assertEqual(findings, [{'elementId': 'qr', 'relatedElementId': 'stroke',
                                     'code': 'qr_quiet_zone_overlap'}])

    def test_alignment_uses_rotated_bounds_and_real_baselines(self):
        items = [layer('a','text',20,30,32,24,style={'fontSize':12}),
                 layer('b','text',90,80,42,36,style={'fontSize':24}),
                 layer('c','text',214,22,50,20,style={'fontSize':10})]
        align_layers(items,[{'mode':'baseline','ids':['a','b','c']},{'mode':'space-x','ids':['a','b','c']}])
        baselines = [e['y']+metrics_for(e['style'], TEXT_LAYOUT_SCALE).baseline/TEXT_LAYOUT_SCALE for e in items]
        self.assertEqual(len(set(baselines)), 1)
        a,b,c = map(bounds,items)
        self.assertAlmostEqual(b[0]-a[2],c[0]-b[2])
        items[1]['rotation']=15
        for mode, axis in [('left',0),('center-x',0),('center-y',1)]:
            align_layers(items,[{'mode':mode,'ids':['a','b','c']}])
            boxes = list(map(bounds,items))
            anchors = [box[axis] if mode=='left' else (box[axis]+box[axis+2])/2 for box in boxes]
            self.assertTrue(all(math.isclose(v,anchors[0]) for v in anchors))
        for i, item in enumerate(items):
            item['y'] = 20 + i*i*35
        align_layers(items, [{'mode':'space-y', 'ids':['a','b','c']}])
        a,b,c = map(bounds, items)
        self.assertAlmostEqual(b[1]-a[3], c[1]-b[3])

    def test_template_uses_image_aspect_subject_and_colour(self):
        image = self.artwork()
        portrait = self.artwork(size=(120,330))
        profile = {'name':'Ayla','avatar':image.name}
        wide, report = instantiate(self.catalog,'folio',profile,base=self.base)
        self.assertEqual(report['faces']['front']['composition'], 'banner')
        self.assertEqual(report['paletteSource'],'image')
        palette = next(p for p in read_json(CHARACTER_CATALOG)['palettes'] if p['id']==report['palette'])
        self.assertEqual(wide['front']['backgroundColor'], int('ff'+palette['roles']['canvas'][1:], 16))
        _, fixed = instantiate(self.catalog,'folio',profile,'midnight',self.base)
        self.assertEqual(fixed['palette'],'midnight')
        _, tall = instantiate(self.catalog,'polaroid',dict(profile,avatar=portrait.name),base=self.base)
        self.assertEqual(tall['faces']['front']['composition'], 'column')
        for file in (image, portrait):
            info = analyze(file)
            crop = automatic_crop(info, 120, 150)
            e = layer('art','image',0,0,120,150,style=crop)
            self.assertTrue(projected_regions(e,info,info['regions']))
            if file == image:
                self.assertLess(crop['cropAlignX'], 0)


if __name__ == '__main__':
    unittest.main()
