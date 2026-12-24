"""Offline checks for the bundled example."""

import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))

replay = mod["replay"]
first, last = mod["trace"]


class DecisionTests(unittest.TestCase):
    def test_cutoff(self):
        early = replay([first, last], 5, 120)
        self.assertEqual(early, replay([first], 5, 120))
        self.assertEqual(
            (early["snapshot_id"], early["fill_ids"], early["held"], early["released"]),
            ("S1", ["A", "B"], 1, 0),
        )
        self.assertEqual(replay([first, last], 5, 149)["released"], 0)
        self.assertEqual(replay([last, first], 5, 150)["released"], 1)

    def test_late_older_snapshot(self):
        late = first._replace(read_ms=170)
        self.assertEqual(replay([last, late], 5, 170)["snapshot_id"], "S2")

    def test_duplicates(self):
        dup = first._replace(fills=first.fills * 2)
        self.assertEqual(replay([dup, dup], 5, 100)["filled"], 4)

    def test_unavailable(self):
        with self.assertRaises(ValueError):
            replay([first], 5, 89)

    def test_bad_evidence(self):
        for bad in [
            last._replace(id="S1"),
            last._replace(status="filled"),
            last._replace(fills=(("A", 2),)),
            last._replace(fills=last.fills + (("A", 1),)),
            last._replace(source_ms=155),
            last._replace(fills=last.fills + (("C", 2),)),
        ]:
            self.assertEqual(replay([first, bad], 5, 120)["released"], 0)
            with self.assertRaises(ValueError):
                replay([first, bad], 5, 200)

    def test_terminal(self):
        late = last._replace(id="S3", source_ms=160, read_ms=180, status="working")
        with self.assertRaises(ValueError):
            replay([first, last, late], 5, 200)


if __name__ == "__main__":
    unittest.main()
