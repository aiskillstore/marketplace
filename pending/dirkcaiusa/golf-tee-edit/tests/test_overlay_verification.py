import importlib.util
from pathlib import Path
import unittest
import numpy as np
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

SPEC = importlib.util.spec_from_file_location('verify_export', Path(__file__).resolve().parents[1] / 'scripts/verify_export.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class OverlayVerificationTests(unittest.TestCase):
    def test_graphics_are_excluded_but_background_changes_remain_visible(self):
        base = np.zeros((2, 20, 20, 3), dtype=np.uint8)
        output = base.copy(); output[:, 1:4, 1:6] = 200
        region = dict(start_frame=0, end_frame_exclusive=2, x=1, y=1, width=5, height=3)
        self.assertEqual(MODULE.background_errors(output, base, [0, 1], [region], 20, 20).tolist(), [0, 0])
        output[:, 10:] = 40
        self.assertGreater(MODULE.background_errors(output, base, [0], [region], 20, 20)[0], 2)

    def test_cannot_hide_entire_picture_or_use_out_of_bounds_regions(self):
        frames = np.zeros((2, 20, 20, 3), dtype=np.uint8)
        for width in (20, 21):
            with self.subTest(width=width), self.assertRaises(ValueError):
                MODULE.background_errors(frames, frames, [0], [dict(start_frame=0,end_frame_exclusive=2,x=0,y=0,width=width,height=20)],20,20)


if __name__ == '__main__':
    unittest.main()
