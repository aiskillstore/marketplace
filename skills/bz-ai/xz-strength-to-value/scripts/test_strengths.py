import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = Path(__file__).resolve().parent / "strengths.py"
sys.path.insert(0, str(Path(__file__).resolve().parent))
import strengths


class StrengthsTests(unittest.TestCase):
    def test_existing_and_malformed_example_files(self):
        expected_status = {
            "case-1.json": "REVIEW",
            "case-2.json": "NEEDS_EXAMPLES",
            "case-3.json": "INVALID_INPUT",
            "case-4.json": "REVIEW",
            "case-5.json": "REVIEW",
            "case-6.json": "NEEDS_EXAMPLES",
            "case-7.json": "INVALID_INPUT",
        }
        for name, expected in expected_status.items():
            data = json.loads((ROOT / "examples" / name).read_text(encoding="utf-8-sig"))
            res = strengths.run(data)
            self.assertEqual(res["status"], expected, msg=name)

    def test_unhashable_and_non_string_fields_return_invalid_input(self):
        for bad_state in (["observed"], {"v": "observed"}, 123, None, True):
            res = strengths.run({
                "events": [{
                    "id": "e1",
                    "state": bad_state,
                    "action": "a",
                    "result": "r",
                    "reference": "ref",
                    "tags": ["quality_control"],
                }]
            })
            self.assertEqual(res, {"status": "INVALID_INPUT"})

        for bad_payload in (
            [],
            {"events": "not-a-list"},
            {"events": ["not-a-dict"]},
            {"events": [{"id": "   ", "state": "observed", "tags": ["delivery"]}]},
            {"events": [{"id": "e1", "state": "observed", "tags": "delivery"}]},
            {"events": [{"id": "e1", "state": "observed", "tags": [["delivery"]]}]},
        ):
            self.assertEqual(strengths.run(bad_payload), {"status": "INVALID_INPUT"})

    def test_non_string_payment_or_lead_fields_ignored_safely(self):
        res = strengths.run({
            "events": [{
                "id": "e1",
                "state": "observed",
                "action": "Fixed flow",
                "result": "Reduced errors",
                "reference": "synthetic-log",
                "tags": ["delivery"],
                "payment_received": True,
                "payment_reference": ["not-a-string"],
                "audience": {"bad": 1},
                "task": 42,
            }]
        })
        self.assertEqual(res["status"], "REVIEW")
        self.assertEqual(res["payment_evidence_ids"], [])
        self.assertEqual(res["opportunity_leads"], [])

    def test_cli_missing_arg_and_invalid_json_do_not_crash(self):
        proc_empty = subprocess.run(
            [sys.executable, "-B", str(SCRIPT)],
            capture_output=True, text=True, encoding="utf-8",
        )
        self.assertEqual(proc_empty.returncode, 0)
        self.assertEqual(json.loads(proc_empty.stdout), {"status": "INVALID_INPUT"})

        with tempfile.TemporaryDirectory() as td:
            bad = Path(td) / "bad.json"
            bad.write_text("{not valid json", encoding="utf-8")
            proc_bad = subprocess.run(
                [sys.executable, "-B", str(SCRIPT), str(bad)],
                capture_output=True, text=True, encoding="utf-8",
            )
            self.assertEqual(proc_bad.returncode, 0)
            self.assertEqual(json.loads(proc_bad.stdout), {"status": "INVALID_INPUT"})


if __name__ == "__main__":
    unittest.main()
