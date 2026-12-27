"""Offline checks for the bundled example."""

import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))

settle = mod["settlement"]
lots = mod["lots"]
Purchase = mod["Purchase"]


class PayoutTests(unittest.TestCase):
    def test_outcomes(self):
        for event, gross, net in [
            ("YES", 400, 88),
            ("NO", 200, -112),
            ("VOID", 300, -12),
        ]:
            result = settle(lots, event)
            self.assertEqual(
                (result["cost"], result["fees"], result["gross"], result["net"]),
                (310, 2, gross, net),
            )
            self.assertIsNone(result["credited"])

    def test_pending(self):
        report = settle(lots, "PENDING")
        self.assertIsNone(report["gross"])
        self.assertIsNone(report["net"])
        with self.assertRaises(ValueError):
            settle(lots, "PENDING", [("R", 100)])

    def test_credit_replay(self):
        report = settle(lots, "YES", [("x", 100), ("x", 100), ("y", 300)])
        self.assertEqual((report["credited"], report["owed"]), (400, 0))
        self.assertEqual(settle(lots, "YES", [])["owed"], 400)
        with self.assertRaises(ValueError):
            settle(lots, "YES", [("x", 100), ("x", 101)])

    def test_pair_conservation(self):
        pair = [Purchase("YES", 1, 65, 0), Purchase("NO", 1, 35, 0)]
        for decision in ("YES", "NO", "VOID"):
            self.assertEqual(settle(pair, decision)["net"], 0)

    def test_invalid(self):
        for lot in [
            Purchase("UP", 1, 5, 0),
            Purchase("YES", 0, 10, 0),
            Purchase("NO", True, 0, 0),
            Purchase("YES", 3, 101, 0),
            Purchase("YES", 2, 50, -1),
        ]:
            with self.assertRaises(ValueError):
                settle([lot], "YES")
        with self.assertRaises(ValueError):
            settle(lots, "CLOSED")


if __name__ == "__main__":
    unittest.main()
