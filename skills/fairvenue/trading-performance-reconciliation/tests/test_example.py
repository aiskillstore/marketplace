"""Offline checks for the bundled example."""

import runpy
import unittest
from fractions import Fraction
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))


volume = mod["volume"]
maker = mod["maker"]
pct = mod["daily_percent"]


class PerformanceTests(unittest.TestCase):
    def test_comparison(self):
        result = mod["compare"](
            mod["rows"],
            mod["marks"],
            mod["flows"],
            {"maker": 20000, "taker": 10000},
            Fraction("0.50"),
        )
        self.assertEqual(result["volume_cents"], {"maker": 20000, "taker": 10100})
        self.assertEqual(result["diff_cents"], {"maker": 0, "taker": 100})
        self.assertEqual(result["diff_pp"], 0)
        self.assertEqual((result["final_count"], result["pending"]), (2, ["C"]))

    def test_utc_edges(self):
        for second, accepted in [(-1, 0), (0, 1), (86399, 1), (86400, 0)]:
            self.assertEqual(volume([maker._replace(second=second)])[1], accepted)

    def test_conflicts(self):
        for update in [
            maker._replace(units=3),
            maker._replace(status="pending"),
            maker._replace(role="bid"),
            maker._replace(price_cents=True),
        ]:
            with self.assertRaises(ValueError):
                volume([maker, update])
        self.assertEqual(volume([maker._replace(status="void")])[1], 0)

    def test_compounding(self):
        self.assertEqual(pct([100, 110] + [99] * 23, [0] * 24), -1)
        self.assertEqual(pct([100] + [80] * 24, [-20] + [0] * 23), 0)
        self.assertEqual(pct(mod["marks"], mod["flows"]), Fraction(1, 2))

    def test_bad_windows(self):
        for series in [[0] * 25, [1] * 24, [1] * 26, [1] * 25]:
            with self.assertRaises(ValueError):
                pct(series, [2] + [0] * 23)


if __name__ == "__main__":
    unittest.main()
