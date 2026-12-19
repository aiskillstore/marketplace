import hashlib
import io
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import card_fonts
from card_templates import find_card_fonts
from card_text import font_for, missing_glyphs

JP = 'ext.google.noto-sans-jp.v1'


class UpstreamFontTests(unittest.TestCase):
    def test_checksum_failure_leaves_no_usable_font(self):
        record = card_fonts.sources()[JP]['install']
        invalid = bytes(record['size'])
        with TemporaryDirectory() as cache, patch.dict(os.environ, {'KIRAIFY_FONT_CACHE': cache}):
            with patch.object(card_fonts, 'urlopen', return_value=io.BytesIO(invalid)):
                with self.assertRaisesRegex(ValueError, 'SHA-256 mismatch'):
                    card_fonts.fetch_fonts([JP])
            self.assertIsNone(card_fonts.cached_font(JP))
            self.assertFalse(find_card_fonts(JP, portable=True)['fonts'])

    def test_verified_cache_is_used_by_listing_measurement_and_rendering(self):
        bundle = (card_fonts.FONTS / 'noto-sans-sc.ttf').read_bytes()
        record = card_fonts.sources()[JP]
        fixture = {**record, 'install': {**record['install'], 'size': len(bundle),
                                        'sha256': hashlib.sha256(bundle).hexdigest()}}
        with TemporaryDirectory() as cache, patch.dict(os.environ, {'KIRAIFY_FONT_CACHE': cache}):
            with patch.object(card_fonts, 'sources', return_value={JP: fixture}):
                with patch.object(card_fonts, 'urlopen', return_value=io.BytesIO(bundle)) as network:
                    installed, = card_fonts.fetch_fonts([JP])['fonts']
                    self.assertEqual(network.call_args.args[0].full_url, record['downloadUrl'])
                    self.assertEqual(installed['status'], 'installed')
                    self.assertTrue(Path(installed['licensePath']).is_file())
                with patch.object(card_fonts, 'urlopen', side_effect=AssertionError('unexpected network')):
                    self.assertEqual(card_fonts.fetch_fonts([JP])['fonts'][0]['status'], 'cached')
                    self.assertTrue(find_card_fonts(JP, portable=True)['fonts'][0]['portable'])
                    self.assertEqual(font_for({'fontFamily': JP}, 1).path, installed['path'])
                    self.assertFalse(missing_glyphs('設計', JP))
