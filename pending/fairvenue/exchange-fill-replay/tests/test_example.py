"""Cross-check every representation and exercise replay against a stateful consumer."""

import csv
import json
import runpy
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = runpy.run_path(str(ROOT / "scripts/example.py"))
Reference = EXAMPLE["Reference"]
check = EXAMPLE["check"]
CASES = json.loads((ROOT / "data/v1.json").read_text(encoding="utf-8"))["cases"]


class ReplayTest(unittest.TestCase):
    def test_reference(self):
        self.assertEqual(check(), 6)

    def test_partial_fill_then_reconnect(self):
        consume = Reference(3, "rest")
        first, repeat, second = CASES[0]["deliveries"]
        self.assertEqual(consume([first])["resting"], 2)
        self.assertEqual(consume([repeat, second]), CASES[0]["expected"])
        self.assertEqual(consume([second, first]), CASES[0]["expected"])

    def test_conservation(self):
        for case in CASES:
            with self.subTest(case=case["id"]):
                result = Reference(case["requested"], case["remainder"])(
                    case["deliveries"]
                )
                self.assertEqual(
                    result["filled"] + result["resting"] + result["cancelled"],
                    case["requested"],
                )

    def test_conflict_and_overfill_leave_state_intact(self):
        consume = Reference(3, "rest")
        a, _, b = CASES[0]["deliveries"]
        before = consume([a])
        for conflict in ({**a, "price": "99.99"}, {**a, "units": 2}):
            with self.assertRaisesRegex(ValueError, "Conflicting fill"):
                consume([b, conflict])
            self.assertEqual(consume([]), before)
        with self.assertRaisesRegex(ValueError, "Overfill"):
            consume([{**b, "units": 3}])
        self.assertEqual(consume([]), before)

    def test_invalid_inputs(self):
        for args in ((0, "rest"), (True, "rest"), (2, "unknown")):
            with self.assertRaises(ValueError):
                Reference(*args)
        a = CASES[0]["deliveries"][0]
        for patch in ({"units": -1}, {"price": 100.0}, {"price": "NaN"}, {"id": ""}):
            with self.assertRaises(ValueError):
                Reference(3, "rest")([{**a, **patch}])

    def test_detects_double_counting_on_second_pass(self):
        def double_counts(requested, remainder):
            reference = Reference(requested, remainder)
            counted = 0

            def accept(batch):
                nonlocal counted
                out = reference(batch)
                counted += out["filled"]
                out["filled"] = counted
                return out

            return accept

        with self.assertRaisesRegex(
            AssertionError, r"1/6 .*replay 2, filled got 6, expected 3"
        ):
            check(double_counts)

    def test_skill_matches_json(self):
        text = (ROOT / "SKILL.md").read_text(encoding="utf-8")
        raw = text.split("## FairVenue fill replay v1", 1)[1].strip()
        cases, _ = json.JSONDecoder().raw_decode(raw)
        self.assertEqual(cases, CASES)

    def test_csv_matches_json(self):
        with (ROOT / "data/v1.csv").open(newline="", encoding="utf-8") as file:
            rows = list(csv.DictReader(file))
        expected = []
        for case in CASES:
            for index, fill in enumerate(case["deliveries"] or [{}], 1):
                expected.append(
                    {
                        "case_id": case["id"],
                        "requested": str(case["requested"]),
                        "remainder": case["remainder"],
                        "sequence": str(index) if fill else "",
                        "fill_id": fill.get("id", ""),
                        "units": str(fill.get("units", "")),
                        "price": fill.get("price", ""),
                        **{
                            k: "" if v is None else str(v)
                            for k, v in case["expected"].items()
                        },
                    }
                )
        self.assertEqual(rows, expected)
