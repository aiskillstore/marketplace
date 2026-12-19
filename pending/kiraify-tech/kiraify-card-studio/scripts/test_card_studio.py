"""Behavioral tests for portable artifacts; run with python -m unittest discover."""
import copy
import tempfile
import unittest
from pathlib import Path

import card_studio as studio
from PIL import Image


def element(eid='one', kind='shape', **overrides):
    return dict(id=eid, type=kind, x=10, y=10, w=80, h=50, style={'color': 0xffff0000}, **overrides)


def design(elements=None):
    scene = dict(canvasWidth=340, canvasHeight=214.4065420561, backgroundColor=0xffffffff, elements=elements or [])
    return dict(version='json_card_v1', renderer='json_card_scene', templateId='test', variables={}, front=scene, back=copy.deepcopy(scene))


class StudioTests(unittest.TestCase):
    def test_cover_crop_follows_native_image_alignment(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'two-colors.png'
            source = Image.new('RGB', (120, 40), 'red')
            source.paste('blue', (60, 0, 120, 40))
            source.save(path)
            for position, expected in ((-1, (255, 0, 0)), (1, (0, 0, 255))):
                layer = element(kind='image', fallback=path.name)
                layer.update(w=40, h=40, style={'fit':'cover', 'shape':'rect', 'cropAlignX':position})
                result = studio.element_layer(layer, {}, Path(folder), 1, [])
                self.assertEqual(result.getpixel((20,20))[:3], expected)

    def test_rejects_invalid_geometry_and_binding(self):
        for value in [True, float('inf'), float('nan'), -1, 0]:
            data = design()
            data['front']['canvasWidth'] = value
            self.assertFalse(studio.validate(data)['ok'])
        data = design([element()])
        data['front']['elements'][0]['binding'] = 'socialLinks[0].title'
        self.assertFalse(studio.validate(data)['ok'])
        data['front']['elements'][0]['binding'] = 'socialLinks[0].identifier'
        self.assertTrue(studio.validate(data)['ok'])

    def test_duplicate_ids_and_hex_strings_are_errors(self):
        self.assertFalse(studio.validate(design([element(), element()]))['ok'])
        data = design()
        data['front']['backgroundColor'] = '#ffffff'
        self.assertFalse(studio.validate(data)['ok'])

    def test_z_order_and_alpha_compositing(self):
        bottom = element('bottom', zIndex=10)
        top = element('top', zIndex=20, opacity=.5)
        top['style']['color'] = 0xff0000ff
        image = studio.render_scene(design([top, bottom])['front'], {}, Path('.'), 340, [])
        r, g, b, a = image.getpixel((40, 40))
        self.assertLess(abs(r - 127), 2)
        self.assertEqual(g, 0)
        self.assertLess(abs(b - 128), 2)
        self.assertEqual(a, 255)

    def test_hide_when_empty_uses_fallback_like_app(self):
        e = element(kind='text', binding='name', fallback='Fallback', hideWhenEmpty=True)
        self.assertEqual(studio.resolve(e, {'name': ''}), 'Fallback')
        self.assertEqual(studio.resolve({'binding': 'socialLinks[1].url'}, {'socialLinks': [{}, {'url': 'https://example.com'}]}), 'https://example.com')

    def test_unsupported_style_and_missing_assets_do_not_silently_disappear(self):
        e = element()
        e['style']['geometry'] = {'type': 'star'}
        with self.assertRaisesRegex(ValueError, 'does not implement'):
            studio.element_layer(e, {}, Path('.'), 1, [])
        e = element(kind='image', fallback='https://example.com/a.png')
        e['style'] = {}
        with self.assertRaisesRegex(ValueError, 'local image'):
            studio.element_layer(e, {}, Path('.'), 1, [])

    def test_photo_face_and_relative_asset_resolution(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            Image.new('RGB', (340, 214), '#123456').save(root / 'photo.png')
            data = design()
            data['front'].update(photoFace=True, backgroundImageUrl='photo.png')
            image = studio.render_scene(data['front'], {}, root, 340, [])
            self.assertEqual(image.getpixel((170, 100)), (18, 52, 86, 255))
            data['front']['elements'] = [element()]
            self.assertFalse(studio.validate(data)['ok'])

    def test_text_overflow_is_reported_and_chinese_renders(self):
        e = element(kind='text', fallback='星屿名片工作室视觉设计')
        e['style'] = {'fontSize': 25, 'fontFamily': 'Noto Sans SC', 'color': 0xff000000}
        issues = []
        image = studio.element_layer(e, {}, Path('.'), 2, issues)
        self.assertTrue(image.getbbox())
        self.assertTrue(any('ellipsized' in issue for issue in issues))

    def test_latin_case_and_punctuation_use_the_same_baseline(self):
        def top(text):
            return studio.text_layer((80, 48), text, {'fontSize': 32}, 1, [], 'label').getbbox()[1]
        self.assertLess(top('H'), top('x'))
        self.assertGreater(top('。'), top('H'))

    def test_zero_text_and_all_portable_primitives(self):
        image = studio.text_layer((100, 40), 0, {'fontSize': 20}, 1, [], 'zero')
        self.assertIsNotNone(image.getbbox())
        styles = {
            'line': {'color': 0xff112233},
            'gradient_rect': {'colors': [0xffff0000, 0xff0000ff], 'begin': 'centerLeft', 'end': 'centerRight'},
            'pattern_rect': {'kind': 'grid', 'lineColor': 0xff000000, 'spacing': 12, 'opacity': .8},
            'polygon': {'sides': 5, 'isStar': True, 'color': 0xffffcc00},
            'circle': {'color': 0xff00ff00},
            'glow_circle': {'color': 0xff00ff00, 'blur': 4},
        }
        for kind, style in styles.items():
            e = element(kind=kind)
            e['style'] = style
            layer = studio.element_layer(e, {}, Path('.'), 2, [])
            self.assertIsNotNone(layer.getbbox(), kind)
            if kind == 'gradient_rect':
                self.assertGreater(layer.getpixel((0, 50))[0], 250)
                self.assertGreater(layer.getpixel((159, 50))[2], 250)
        e = element(rotation=45)
        layer = studio.element_layer(e, {}, Path('.'), 2, [])
        self.assertGreater(layer.height, 100)

    def test_perspective_rectification_keeps_corner_order(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            image = Image.new('RGB', (100, 100), 'white')
            image.paste('red', (0, 0, 50, 50))
            image.paste('blue', (50, 50, 100, 100))
            image.save(root / 'source.png')
            studio.inspect_image(root / 'source.png', root / 'out', quad=[0, 0, 100, 0, 100, 100, 0, 100], size=[100, 100])
            with Image.open(root / 'out/reference.png') as result:
                self.assertEqual(result.getpixel((20, 20)), (255, 0, 0))
                self.assertEqual(result.getpixel((80, 80)), (0, 0, 255))

    def test_real_qr_has_a_white_quiet_zone(self):
        e = element(kind='qr', fallback='https://example.com')
        e.update(w=100, h=100, style={'color': 0xff000000, 'backgroundColor': 0xffffffff})
        image = studio.element_layer(e, {}, Path('.'), 4, [])
        self.assertEqual(image.getpixel((25, 25)), (255, 255, 255, 255))
        # getcolors() rather than getdata(): the latter is deprecated in
        # Pillow 12 and removed in 14, while getcolors works on every
        # supported Pillow, including the 11.3 that Python 3.9 resolves to.
        colors = {color for _, color in image.getcolors(maxcolors=image.width * image.height)}
        self.assertIn((0, 0, 0, 255), colors)

    def test_preprocess_and_compare_artifacts(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / 'source.png'
            Image.new('RGB', (400, 300), '#446688').save(source)
            report = studio.inspect_image(source, root / 'inspect', [40, 30, 380, 244])
            self.assertEqual(report['preparedSize'], (340, 214))
            prepared = root / 'inspect/reference.png'
            diff = studio.compare(prepared, prepared, root / 'diff')
            self.assertEqual(diff['maeRGB'], 0)
            with self.assertRaisesRegex(ValueError, 'aspect mismatch'):
                studio.compare(source, prepared, root / 'bad')

    def test_renderer_writes_both_sides_and_report(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / 'design.json'
            studio.write_json(source, design([element()]))
            result = studio.render(source, root / 'out', width=340)
            self.assertFalse(result['appPixelParity'])
            for name in ('front', 'back', 'preview'):
                self.assertTrue(Path(result['items'][0]['files'][name]).is_file())


if __name__ == '__main__':
    unittest.main()
