"""Synthetic artwork exercises all print treatments and layouts offline."""
import io
import json
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import card_studio as studio
from card_materials import EFFECTS, source_image, treat
from PIL import Image, ImageDraw
from print_cards import CATALOG, LAYOUTS


class PrintTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.source = self.root/'cutout.png'
        im = Image.new('RGBA', (200, 380))
        brush = ImageDraw.Draw(im)
        brush.ellipse((35, 14, 164, 144), '#e0b060')
        brush.ellipse((60, 43, 99, 83), '#222830')
        brush.line([(51, 98), (126, 98)], '#ffffff88', 5)
        brush.polygon([(100, 100), (16, 352), (183, 352)], '#556088')
        im.save(self.source)
        self.im, self.info = source_image(self.source)
        self.profile = self.root/'profile.json'

    def cli(self, *args, success=True):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = studio.main(list(map(str, args)))
        self.assertEqual(code, 0 if success else 1, err.getvalue() or out.getvalue())
        return out.getvalue() if success else err.getvalue()

    def test_registered_treatments_and_opacity(self):
        self.assertEqual(self.info['crop'], [16, 14, 184, 353])
        original = self.im.tobytes()
        results = set()
        for effect in EFFECTS:
            im = treat(self.im, effect, stroke=3)
            results.add(im.tobytes())
            if effect in ('contour', 'sticker'):
                self.assertEqual(im.size, (self.im.width+8, self.im.height+8))
                self.assertEqual(im.getpixel((88, 4-2))[3], 255)
                self.assertEqual(im.getpixel((88, 36))[3], 0 if effect=='contour' else 255)
            else:
                self.assertEqual(self.im.getchannel('A').tobytes(), im.getchannel('A').tobytes())
        self.assertEqual(len(results), len(EFFECTS))
        self.assertEqual(self.im.tobytes(), original)
        self.assertNotEqual(treat(self.im,'halftone', pitch=8).tobytes(), treat(self.im,'halftone').tobytes())

    def test_duotone_endpoints(self):
        im = Image.new('RGBA',(2,1),'black')
        im.putpixel((1,0),(255,255,255,255))
        dark, light = (19,39,87,255), (255,243,217,255)
        for effect, expected in [('duotone',[dark,light]), ('negative',[light,dark])]:
            self.assertEqual([treat(im,effect).getpixel((x,0)) for x in range(2)], expected)

    def test_cli_catalog_and_crop(self):
        dest = self.root/'study'
        self.cli('materials',self.source,'--out',dest,'--crop',0,5,175,180,
                 '--effect','contour','--effect','contour','--effect','duotone','--stroke',5)
        index = studio.read_json(dest/'materials.json')
        self.assertEqual(index['source']['crop'], [0,5,175,180])
        self.assertEqual(list(index['assets']), ['contour', 'duotone'])
        self.assertEqual(index['assets']['contour']['padding'], 6)
        self.assertEqual(index['assets']['duotone']['size'], [175,175])
        self.assertTrue((dest/'proof.png').exists())
        self.assertIn('new material', self.cli('materials',self.source,'--out',dest,success=False))

    def test_reject_invalid_inputs_without_partial_output(self):
        dest = self.root/'study'
        for options in [('--crop',0,0,8,8),('--crop',0,-1,60,90),('--pitch',2),('--ink','red'),('--stroke',0)]:
            self.cli('materials',self.source,'--out',dest,*options,success=False)
            self.assertFalse(dest.exists())
        Image.new('RGBA',(16,16)).save(self.source)
        with self.assertRaises(ValueError):
            source_image(self.source)
        self.source.write_bytes(b'invalid')
        self.cli('materials',self.source,'--out',dest,success=False)
        self.assertFalse(dest.exists())

    def test_opaque_photo_skips_cutout_effects(self):
        dest = self.root/'photo'
        self.im.convert('RGB').save(self.source)
        self.assertIn('transparent cutout', self.cli('materials',self.source,'--out',dest,
                      '--effect','original','--effect','sticker',success=False))
        self.cli('materials',self.source,'--out',dest)
        self.assertEqual(set(studio.read_json(dest/'materials.json')['assets']),
                         {'original','duotone','negative','engraving','halftone'})

    def test_catalog_compiles_with_independent_lettering_and_safe_contacts(self):
        spec = studio.read_json(CATALOG)
        self.assertEqual(set(spec), set(LAYOUTS))
        self.assertIn('printLayouts', self.cli('grammars'))
        self.assertEqual({k for k,s in spec.items() if s['orientation']=='portrait'},
                         {'star_atlas','bookplate','camellia_letter','bamboo_path'})
        drawn = {'orange_soda','tide_journal','midnight_cat','skate_notes',
                 'camellia_letter','bamboo_path'}
        self.assertTrue(drawn.issubset(spec))
        for style, data in spec.items():
            with self.subTest(style=style):
                profile = dict(name='小星', title='记录员', description='星光收集计划',
                               frontImageUrl=self.source.name, company='PRIVATE',
                               socialLinks=[dict(identifier='@moon', note='PRIVATE'),dict(identifier='PRIVATE')])
                if style == 'star_atlas':
                    profile['email'] = 'sky@example.com'
                studio.write_json(self.profile, profile)
                dest = self.root/style
                self.cli('print-card','--style',style,'--profile',self.profile,'--character-name','星光',
                         '--wordmark','@ASTRA','--credit','test','--out',dest)
                design = studio.read_json(dest/'design.json')
                front = design['front']
                self.assertEqual(front['canvasWidth']==340, data['orientation']=='landscape')
                by_id = {e['id']:e for e in front['elements']}
                self.assertEqual(by_id['owner']['binding'],'name')
                self.assertEqual(by_id['character']['fallback'],'星光')
                self.assertEqual(by_id['wordmark']['fallback'],'@ASTRA')
                if style in drawn:
                    app = studio.read_json(dest/'app-design.json')
                    for side in ('front', 'back'):
                        elements = app[side]['elements']
                        hero, = (e for e in elements if e.get('binding') == 'frontImageUrl')
                        self.assertEqual(hero['id'], 'hero')
                        self.assertEqual(hero['style']['printEffect']['mode'], data[side])
                        self.assertEqual(hero['style']['printEffect']['sampleFile'],
                                         Path(hero['fallback']).name)
                        self.assertTrue((dest/hero['fallback']).is_file())
                        hero.pop('binding')
                        hero['style'].pop('printEffect')
                    self.assertEqual(app, design)
                    self.check_template_draft(dest)
                saved = studio.read_json(dest/'profile.json')
                self.assertNotIn('PRIVATE',str(saved))
                self.assertEqual('socialLinks' in saved, 'email' not in profile)
                manifest = studio.read_json(dest/'manifest.json')
                effects = manifest['appPrintEffects']
                self.assertEqual(effects['front']['mode'], data['front'])
                self.assertEqual(effects['front']['ink'], int('ff'+data['ink'][1:], 16))
                self.assertEqual(effects['back']['version'], 1)
                self.assertEqual(effects['back']['framing'], 'detail' if style == 'screen_zine' else 'portrait')
                self.assertNotIn('sampleFile', effects['front'])
                self.assertIn('company',manifest['unusedFields'])
                self.assertEqual(manifest['sourceCredit'],'test')
                for asset in manifest['generatedAssets']:
                    self.assertTrue((dest/asset['file']).is_file())
                with ZipFile(dest/'v2/card.kiraify') as archive:
                    self.assertNotIn(b'PRIVATE', archive.read('card.json'))
                report = studio.read_json(dest/'v2/layer-report.json')
                for side in ('front','back'):
                    self.assertTrue(report['faces'][side]['zeroTiltPixelMatch'])
                    self.assertTrue(report['faces'][side]['movingIds'])
                for size in ('1360','340'):
                    self.assertTrue(studio.read_json(dest/'output'/size/'render-report.json')['ok'])

        comparison = self.root/'comparison.png'
        self.assertIn('print-card',self.cli('grammars','--style','bookplate'))
        self.cli('print-sheet', *(self.root/style for style in sorted(spec)), '--out',comparison)
        with Image.open(comparison) as image:
            self.assertEqual(image.width,1512)
            self.assertGreater(image.height,1000)

    def check_template_draft(self, dest):
        metadata = dest/'draft.json'
        self.cli('print-draft', dest, '--out', metadata)
        plan = studio.read_json(metadata)
        self.assertNotIn('PRIVATE', str(plan))
        self.assertEqual(len(plan['assets']), 9)
        urls = {slot:f'https://cdn.example.com/{i}.webp' for i,slot in enumerate(plan['assets'])}
        mapping = dest/'urls.json'
        release = dest/'payload.json'
        studio.write_json(mapping, dict(urls, thumbnail='file:///tmp/local.png'))
        self.cli('print-draft', dest, '--urls', mapping, '--out', release, success=False)
        self.assertFalse(release.exists())
        studio.write_json(mapping, urls)
        self.cli('print-draft', dest, '--urls', mapping, '--out', release)
        body = studio.read_json(release)
        self.assertFalse(body['is_public'])
        self.assertNotIn('@moon', str(body))
        theme = body['theme_config']
        self.assertEqual(theme['previewAssets']['backPreviewUrl'], urls['backPreview'])
        design = json.loads(theme['cardDesign'])
        self.assertEqual([face['side'] for face in theme['cardDocument']['faces']], ['front','back'])
        for face in theme['cardDocument']['faces']:
            side = face['side']
            base, decor = face['motion']['parallaxLayers']
            self.assertEqual(base['source'], 'card')
            self.assertNotEqual(decor['id'], 'hero')
            self.assertEqual(decor['imageUrl'], urls[f'v2/{side}-layer-2.png'])
            elements = design[side]['elements']
            self.assertNotIn(decor['id'], [e['id'] for e in elements])
            hero, = [e for e in elements if e.get('binding')=='frontImageUrl']
            schema, = [e for e in body['element_schema']
                       if e['side']==side and e['binding']=='frontImageUrl']
            self.assertEqual(hero['style'], schema['style'])
            self.assertEqual(hero['style']['printEffect']['sampleFile'], hero['fallback'].split('/')[-1])
            self.assertTrue(all(e['hideWhenEmpty'] for e in elements
                                if e['type']=='text' and e.get('binding')))

    def test_included_character_and_credit(self):
        dest = self.root/'sample'
        self.cli('print-example','--style','tide_journal','--out',dest)
        self.assertEqual(studio.read_json(dest/'profile.json')['name'], '洛潮')
        manifest = studio.read_json(dest/'manifest.json')
        self.assertIn('ImageGen', manifest['sourceCredit'])
        self.assertEqual(manifest['sourceImages'][0]['file'],'tide_journal.png')

    def test_long_label_does_not_leave_partial_draft(self):
        dest = self.root/'bad'
        studio.write_json(self.profile, dict(name='星'*48,frontImageUrl=self.source.name))
        msg = self.cli('print-card','--style','priority_mail','--profile',self.profile,
                       '--character-name','星光','--wordmark','STAR','--out',dest,success=False)
        self.assertIn('front.owner',msg)
        self.assertFalse(dest.exists())
