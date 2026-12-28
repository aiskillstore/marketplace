"""Offline checks for the bundled example."""

import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))

replay = mod["replay"]
sides = {"bid": 98, "ask": 101}


def snap(n):
    return ("snapshot", n, 0, sides)


def delta(n, **values):
    return ("delta", n, 0, values)


class BookTests(unittest.TestCase):
    def test_examples(self):
        data = mod["cases"]()
        for case in data["cases"]:
            with self.subTest(case=case["name"]):
                rows = case["events"]
                self.assertEqual(
                    list(replay([row[:4] for row in rows], data["max_age_ms"])),
                    [row[-1] for row in rows],
                )

    def test_high_water_mark(self):
        events = [
            snap(1),
            delta(4, ask=103),
            delta(6, bid=97),
            snap(5),
            snap(6),
            snap(6),
        ]
        self.assertEqual(
            list(replay(events)),
            ["ready", "gap", "resync", "ignore-old", "ready", "ignore-old"],
        )

    def test_clear_then_restore(self):
        events = [snap(2), delta(3, bid=None), delta(4, ask=105), delta(5, bid=101)]
        self.assertEqual(
            list(replay(events)), ["ready", "one-sided", "one-sided", "ready"]
        )

    def test_locked_then_resync(self):
        events = [
            delta(1, ask=99),
            snap(2),
            delta(3, bid=101),
            delta(4, ask=102),
            snap(5),
        ]
        self.assertEqual(
            list(replay(events)), ["resync", "ready", "crossed", "resync", "ready"]
        )

    def test_invalid_rows(self):
        for row in [
            snap(-1),
            snap(True),
            ("snapshot", 1, -1, sides),
            ("trade", 1, 0, sides),
            delta(1, price=10),
            delta(1, bid=0),
            delta(1, bid=False),
            delta(1),
        ]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                list(replay([row]))


if __name__ == "__main__":
    unittest.main()
