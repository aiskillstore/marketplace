"""Verify discovery pages, public-only links and reproducible metadata offline."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree

from lxml import html
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from brand import MARK
from build_trial import cases
from collections_site import BASE, GUIDES, build_guides


class CollectionsTest(unittest.TestCase):
    def test_canonical_static_pages_and_sitemap(self):
        rows = list(cases())
        ids = {r["key"] for r in rows}
        with TemporaryDirectory() as folder:
            temp = Path(folder)
            build_guides(temp, rows, MARK)
            paths = [p.relative_to(temp) for p in temp.rglob("*") if p.is_file()]
            self.assertEqual(len(paths), len(GUIDES)+1)
            for file in paths:
                self.assertEqual((ROOT/'docs'/file).read_text(encoding="utf8"),
                                 (temp/file).read_text(encoding="utf8"))
            entries = [el.text for el in ElementTree.parse(temp/'sitemap.xml').findall('.//{*}loc')]
            self.assertEqual(entries, [BASE] + [BASE+slug+'/' for slug in GUIDES])
            for slug in GUIDES:
                doc = html.fromstring((temp/slug/'index.html').read_text(encoding='utf8'))
                self.assertEqual(doc.xpath('//link[@rel="canonical"]/@href'), [BASE+slug+'/'])
                self.assertGreaterEqual(len(doc.xpath('//article/h2')), 2)
                self.assertFalse(doc.xpath('//script|//iframe|//form'))
                css, = doc.xpath('//style/text()')
                expected = b64encode(sha256(css.encode()).digest()).decode()
                self.assertIn(expected, doc.xpath('//meta[@http-equiv]/@content')[0])
                for url in doc.xpath('//article//a/@href'):
                    if url.startswith('../#case-'):
                        self.assertIn(url[9:], ids)
                    else:
                        self.assertTrue(url.startswith('https://'), url)

    def test_social_preview_and_sharing(self):
        doc = html.fromstring((ROOT/'docs/index.html').read_text(encoding='utf8'))
        self.assertEqual(doc.xpath('//meta[@property="og:image"]/@content'), [BASE+'share.png'])
        for slug in GUIDES:
            self.assertIn(BASE+slug+'/', doc.xpath('//a/@href'))
        for filename, size in [('share.png', (1200, 630)), ('poster.png', (1080, 1440))]:
            with Image.open(ROOT/'docs'/filename) as img:
                self.assertEqual(img.size, size)
                img.verify()

    def test_release_and_citation_are_consistent(self):
        text = (ROOT/'CITATION.cff').read_text(encoding='utf8')
        version = re.search(r'^version: "([0-9.]+)"$', text, re.M).group(1)
        bib = (ROOT/'citation.bib').read_text(encoding='utf8')
        self.assertIn('releases/tag/v'+version, bib)
        self.assertIn('## v'+version, (ROOT/'CHANGELOG.md').read_text(encoding='utf8'))
