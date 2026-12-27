"""Non-Word competition checks using temporary synthetic files."""
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from PIL import Image

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
from check_entry import preflight


class EntryChecks(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.manifest = self.folder / "entry.json"
        self.file = self.folder / "submission.csv"
        self.file.write_text("id,score\n001,0.9\n002,0.7\n", encoding="utf-8-sig")
        (self.folder / "sample.csv").write_text("id,score\n002,0\n001,0\n", encoding="utf-8")
        self.spec = {"path": "submission.csv", "kind": "csv", "columns": ["id", "score"],
                     "rows": 2, "id_column": "id", "reference": "sample.csv"}
        self.now = datetime(2030, 4, 1, 8, tzinfo=timezone.utc)

    def check(self, *specs, **kwargs):
        self.manifest.write_text(json.dumps({"files": specs, **kwargs}), encoding="utf-8")
        return preflight(self.manifest, self.now)

    def test_documented_example(self):
        self.assertTrue(self.check(self.spec)["passed"])
        script = [sys.executable, "-X", "utf8", str(SCRIPTS / "check_entry.py"),
                  "entry.json", "--out", "report.json"]
        subprocess.run(script, cwd=self.folder, check=True, capture_output=True, timeout=20)
        report = self.folder / "report.json"
        self.assertTrue(json.loads(report.read_text(encoding="utf-8"))["manual_review_required"])
        self.assertEqual(subprocess.run(script, cwd=self.folder, capture_output=True, timeout=20).returncode, 2)

    def test_csv_order_record_width_count_duplicates_and_missing(self):
        for text in ["score,id\n0.9,001\n0.7,002\n", "id,score\n001,0.9,0\n002,0.7\n",
                     "id,score\n001,0.9\n", "id,score\n001,0.9\n001,0.7\n",
                     "id,score\n,0.9\n002,0.7\n", "id,score\n1,0.9\n002,0.7\n"]:
            with self.subTest(csv=text):
                self.file.write_text(text, encoding="utf-8")
                self.assertFalse(self.check(self.spec)["passed"])
        self.assertTrue(self.check({"path": "submission.csv", "kind": "csv"})["passed"])

    def test_zip_extra_members_and_unsafe_path(self):
        path = self.folder / "files.zip"
        spec = {"kind": "zip", "path": path.name, "members": ["data/report.csv"]}
        with ZipFile(path, "w") as z:
            z.writestr("data/report.csv", "x")
            z.writestr("note.txt", "x")
        self.assertTrue(self.check(spec)["passed"])
        self.assertFalse(self.check({**spec, "only_members": True})["passed"])
        self.assertFalse(self.check({**spec, "members": ["missing.pdf"]})["passed"])
        with ZipFile(path, "a") as z:
            z.writestr("../outside", "x")
        self.assertFalse(self.check(spec)["passed"])
        self.assertFalse((self.folder / "data").exists())

    def test_text_image_and_file_size(self):
        (self.folder / "story.txt").write_bytes("多语言 Café\r\nStory".encode("utf-8"))
        Image.new("RGB", (16, 12)).save(self.folder / "shot.jpg")
        text = {"kind": "text", "path": "story.txt", "max_words": 3, "max_chars": 15}
        image = {"kind": "image", "path": "shot.jpg", "min_width": 16, "height": 12}
        size = {"kind": "file", "path": self.file.name, "max_bytes": self.file.stat().st_size}
        self.assertTrue(self.check(text, image, size)["passed"])
        result = self.check({**text, "max_words": 2}, {**image, "max_height": 10},
                            {**size, "max_bytes": size["max_bytes"] - 1})
        self.assertTrue(all(item["errors"] for item in result["files"]))

    def test_explicit_zone_and_deadline(self):
        self.assertTrue(self.check(self.spec, deadline="2030-04-01T17:01+09:00")["passed"])
        self.assertFalse(self.check(self.spec, deadline="2030-04-01T17:00+09:00")["passed"])
        with self.assertRaises(ValueError):
            self.check(self.spec, deadline="2030-04-01T17:00")

    def test_invalid_manifest_and_path(self):
        for updates in [{"path": "../outside"}, {"reference": "/tmp/other.csv"},
                        {"path": "C:/data.csv"}, {"max_size": 100}, {"rows": True}]:
            self.assertFalse(self.check({**self.spec, **updates})["passed"])
        self.manifest.write_text('{"files":[],"files":[]}', encoding="utf-8")
        with self.assertRaises(ValueError):
            preflight(self.manifest, self.now)


if __name__ == "__main__":
    unittest.main()
