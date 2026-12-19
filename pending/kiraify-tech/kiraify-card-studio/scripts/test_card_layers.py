"""Round trips through the portable V2 exporter, including failure cases."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import card_layers as layers
import card_studio as studio
from PIL import Image
from test_card_studio import design, element


class LayerTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.path = self.root/'design.json'
        self.out = self.root/'proof'

    def export(self, card, plan, profile=None):
        studio.write_json(self.path, card)
        before = self.path.read_bytes()
        report = layers.export_layers(self.path, self.out, profile or {}, plan)
        self.assertEqual(before, self.path.read_bytes())
        self.assertTrue(report['faces']['front']['zeroTiltPixelMatch'])
        with ZipFile(self.out/'card.kiraify') as archive:
            self.assertEqual(archive.namelist(), ['card.json'])
            return json.loads(archive.read('card.json'))

    def test_two_faces_no_double_paint_and_live_type(self):
        name = dict(id='name', type='text', binding='name', x=140, y=80, w=120, h=20, style={})
        card = design([element('badge', rotation=-12, opacity=.6), name])
        doc = self.export(card, {'front': {'badge': .45}}, {'name': 'Test', 'phone': 'PRIVATE'})
        self.assertNotIn('PRIVATE', json.dumps(doc))
        self.assertEqual(doc['schema'], 'card_document_v2')
        self.assertTrue(doc['metadata']['localMotionDraft'])
        front, back = doc['faces']
        self.assertNotIn('motion', back)
        self.assertEqual(len(front['layers']), 1)
        self.assertEqual(len(back['layers']), 2)
        self.assertEqual(len(set(b['id'] for b in doc['blocks'])), 3)
        base, badge = front['motion']['parallaxLayers']
        self.assertEqual(base['source'], 'card')
        self.assertEqual(badge['depth'], .45)
        self.assertEqual(doc['metadata']['legacyCardDesign']['variables']['name'], 'Test')
        self.assertEqual(doc['blocks'][0]['data']['binding'], 'name')
        self.assertEqual(layers.read_png(badge['imageUrl']).getchannel('A').getextrema(), (0, 153))
        with Image.open(self.out/'front-150.png') as thumb:
            self.assertEqual(thumb.width, 150)
        with Image.open(self.out/'front-left.png') as left, Image.open(self.out/'front-right.png') as right:
            self.assertNotEqual(left.tobytes(), right.tobytes())

    def test_embedded_graphics_and_transparent_foreground(self):
        source = Image.new('RGBA', (90, 70), (8, 145, 254, 129))
        source.save(self.root/'art.png')
        image = dict(id='cutout', type='image', binding='avatar', x=20, y=40, w=80, h=70,
                     style={'transparentBackground': True, 'shape': 'rect'})
        card = design([image])
        card['front']['backgroundImageUrl'] = 'art.png'
        doc = self.export(card, {'back': {'cutout': .4}}, {'avatar': 'art.png'})
        self.assertNotIn('art.png', json.dumps(doc))
        self.assertNotIn('motion', doc['faces'][0])
        url = doc['faces'][1]['motion']['parallaxLayers'][1]['imageUrl']
        self.assertEqual(layers.read_png(url).getpixel((10, 10))[3], 129)

    def test_static_and_per_element_fallback(self):
        card = design([dict(id='name', type='text', binding='name', fallback='A', x=20, y=20, w=80, h=30)])
        card['back']['elements'][0]['fallback'] = 'B'
        doc = self.export(card, {})
        self.assertTrue(all('motion' not in face for face in doc['faces']))
        self.assertEqual([b['data']['fallback'] for b in doc['blocks']], ['A', 'B'])

    def test_reject_depth_errors_and_information_layers(self):
        scene = design([element(), element('nm', 'text'), element('code', 'qr')])['front']
        for depths in ({'nope': .2}, {'nm': .2}, {'code': .3}, {'one': True}, {'one': -.1},
                       {'one': 1.1}, {'one': 0}, {str(i): .3 for i in range(8)}):
            with self.subTest(depths=depths), self.assertRaises(ValueError):
                layers.movement_plan(scene, depths, 'front')

    def test_shift_can_hit_qr_even_when_center_clear(self):
        qr = dict(id='qr', type='qr', x=94, y=10, w=64, h=64, fallback='test')
        with self.assertRaisesRegex(ValueError, 'may cover qr'):
            self.export(design([element(), qr]), {'front': {'one': .8}})
        self.assertFalse((self.out/'card.kiraify').exists())

    def test_mobile_qr_with_independent_foreground(self):
        qr = dict(id='code', type='qr', x=205, y=70, w=106, h=106, binding='qrValue',
                  style={'fitQuietZone': True, 'radius': 0})
        card = design([element(), qr])
        self.export(card, {'front': {'one': .9}}, {'qrValue': 'https://example.com'})
        report = studio.read_json(self.out/'layer-report.json')
        self.assertEqual(report['faces']['front']['qrScan'], 'passed')

    def test_back_failure_does_not_leave_stale_front_proofs(self):
        card = design([element('low'), element('high')])
        card['back']['elements'][1]['style']['color'] = 0xff001122
        with self.assertRaisesRegex(ValueError, 'back: zero-tilt'):
            self.export(card, {'back': {'low': .4}})
        self.assertEqual(list(self.out.iterdir()), [])

    def test_depth_reversal_different_rgb_same_alpha(self):
        lower, upper = element('a'), element('b')
        upper['style']['color'] = 0xff0000ff
        with self.assertRaisesRegex(ValueError, 'zero-tilt'):
            self.export(design([lower, upper]), {'front': {'a': .7, 'b': .2}})
        self.assertFalse((self.out/'card.kiraify').exists())

    def test_no_accidental_outside_embedding(self):
        with TemporaryDirectory() as external:
            source = Path(external)/'outside.png'
            Image.new('RGB', (80, 80)).save(source)
            (self.root/'art.png').symlink_to(source)
            card = design([dict(id='photo', type='image', x=0, y=0, w=80, h=80, fallback='art.png')])
            for plan in ({}, {'front': {'photo': .4}}):
                with self.assertRaisesRegex(ValueError, 'inside the project'):
                    self.export(card, plan)


if __name__ == '__main__':
    unittest.main()
