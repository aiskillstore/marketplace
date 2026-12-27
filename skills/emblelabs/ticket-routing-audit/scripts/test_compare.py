"""Black-box tests. Run python3 -B test_compare.py alongside compare.py."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().with_name("compare.py")
KEY = "ticket_id,expected\n"
RESULT = "ticket_id,decision\n"
LABEL = "Desk_39-internal"
OTHER = "Unseen_77"
GOOD = "case-A," + LABEL + "\n"
FILES = (KEY + GOOD, RESULT + GOOD, RESULT + GOOD)
STATES = ("correct", "wrong", "review")


class CompareTests(unittest.TestCase):
    def invoke(self, files, review=100, errors=4, *, reject=False):
        with tempfile.TemporaryDirectory() as d:
            for name, body in zip(("key.csv", "baseline.csv", "candidate.csv"), files):
                (Path(d) / name).write_text(body, encoding="utf-8")
            result = subprocess.run(
                [sys.executable, "-B", str(SCRIPT), "key.csv", "baseline.csv",
                 "candidate.csv", "--max-review", str(review), "--max-errors", str(errors)],
                cwd=d, capture_output=True, text=True, timeout=10, check=False,
            )
        for secret in ("case-A", "case-B", "sample-00", LABEL, OTHER):
            self.assertNotIn(secret, result.stdout + result.stderr)
        if reject:
            self.assertNotEqual(result.returncode, 0)
            return
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_paired_transitions(self):
        # Asymmetry detects swapping baseline and candidate or transposing the table.
        counts = ((2, 1, 1), (3, 1, 2), (1, 1, 1))
        labels = (LABEL, OTHER, "REVIEW")
        rows = [(f"sample-{i}{j}_{n}", labels[i], labels[j])
                for i in range(3) for j in range(3) for n in range(counts[i][j])]
        key = KEY + "".join(f"{k},{LABEL}\n" for k, _, _ in rows)
        before = RESULT + "".join(f"{k},{b}\n" for k, b, _ in reversed(rows))
        after = RESULT + "".join(f"{k},{c}\n" for k, _, c in rows[4:] + rows[:4])
        expected = {s: dict(zip(STATES, row)) for s, row in zip(STATES, counts)}
        for review, errors, baseline_ok, candidate_ok in (
            (4, 6, True, True), (3, 6, True, False),
            (4, 3, False, True), (0, 0, False, False),
        ):
            with self.subTest(review=review, errors=errors):
                data = self.invoke((key, before, after), review, errors)
                self.assertEqual(data["tickets"], 13)
                self.assertEqual(data["transitions"], expected)
                for name, totals, within in (
                    ("baseline", [4, 6, 3], baseline_ok),
                    ("candidate", [6, 3, 4], candidate_ok),
                ):
                    self.assertEqual([data[name][s] for s in STATES], totals)
                    self.assertIs(data[name]["within_limits"], within)

    def test_label_boundaries_and_zero_limits(self):
        row = "0," + "D" * 64 + "\n" + "9" * 64 + ",Z\n"
        data = self.invoke((KEY + row, RESULT + row, RESULT + row), 0, 0)
        self.assertEqual(data["tickets"], 2)
        for name in ("baseline", "candidate"):
            self.assertIs(data[name]["within_limits"], True)
            self.assertEqual(data[name]["correct"], 2)

    def test_invalid_tables(self):
        extra = "case-B," + LABEL + "\n"
        for col, header in enumerate((KEY, RESULT, RESULT)):
            for bad in (
                "", header, "ticket_id,wrong_header\n" + GOOD,
                header + GOOD * 2, header + GOOD + extra,
                header + "case-A\n", header + "case-A,desk,extra\n",
                header + 'case-A,"unterminated\n', header + "case-B," + LABEL + "\n",
            ):
                with self.subTest(file=col, contents=bad):
                    files = list(FILES)
                    files[col] = bad
                    self.invoke(files, reject=True)
        self.invoke((KEY + GOOD + extra, RESULT + GOOD, RESULT + GOOD + extra), reject=True)
        self.invoke((KEY + GOOD + extra, RESULT + GOOD + extra, RESULT + GOOD), reject=True)
        self.invoke((KEY + "case-A,REVIEW\n", *FILES[1:]), reject=True)

    def test_invalid_values(self):
        for col, header in enumerate((KEY, RESULT, RESULT)):
            for bad in ("", " ", "=1+1", "+1", "-label", "_id", "x y", "é", "Q" * 65):
                with self.subTest(file=col, value=bad):
                    files = list(FILES)
                    files[col] = header + f"case-A,{bad}\n"
                    self.invoke(files, reject=True)
        for bad in ("", " ", "=2", "-id", "A" * 65, "ß"):
            with self.subTest(bad_id=bad):
                # Match bad IDs in every file so set equality cannot mask bad syntax.
                self.invoke(tuple(body.replace("case-A", bad) for body in FILES), reject=True)

    def test_negative_limits(self):
        self.invoke(FILES, review=-1, reject=True)
        self.invoke(FILES, errors=-1, reject=True)


if __name__ == "__main__":
    unittest.main()
