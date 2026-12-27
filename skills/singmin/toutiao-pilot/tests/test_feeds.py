from pathlib import Path
import sys
import unittest

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from feeds import merge


class TestFeeds(unittest.TestCase):
    def test_merge(self):
        rows = merge([root / "examples/demo.rss", root / "examples/demo.atom"])
        self.assertEqual(len(rows), 1)
        self.assertEqual(len(rows[0]["sources"]), 2)

