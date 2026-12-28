"""Exercise the public demo without a browser, network, private files or office suite."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from docx import Document
from lxml import html

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import quickstart as demo


class Quickstart(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()

    def test_offline_editable_word_and_linked_sources(self):
        source = demo.EXAMPLE.read_bytes()
        with patch("socket.socket.connect", side_effect=AssertionError), \
                patch("prepare_submission.preview", side_effect=AssertionError), \
                patch("case_library.records", side_effect=AssertionError):
            out = demo.quickstart(self.base / "local example")
        self.assertEqual(out, self.base / "local example")
        original = out / "engineering-job.json"
        self.assertEqual(original.read_bytes(), source)
        job = json.loads((out / "input.json").read_bytes())
        self.assertFalse(job["case_library"])
        self.assertNotIn("max_pages", job["learning"]["rules"])
        self.assertEqual(job["learning"]["rules"]["max_figures"], 1)
        report = json.loads((out / "manifest.json").read_bytes())
        self.assertFalse(report.get("incomplete"))
        self.assertFalse(report["searches"])
        self.assertFalse(report["files"])
        self.assertEqual(report["strategy"]["family"], "engineering")
        self.assertFalse((out / "draft.pdf").exists())
        doc = Document(out / "draft.docx")
        self.assertEqual(len(doc.inline_shapes), 1)
        self.assertEqual(doc.tables[0].cell(2, 3).text, "12")
        self.assertTrue(any("侧向补光" in p.text for p in doc.paragraphs))
        with ZipFile(out / "draft.docx") as package:
            self.assertEqual(package.read("word/media/image1.png"), (out / "diagram.png").read_bytes())
        tree = html.fromstring((out / "index.html").read_text(encoding="utf-8"))
        links = set(tree.xpath("//@href|//@src"))
        self.assertTrue({"draft.docx", "engineering-job.json", "input.json", "diagram.png"} <= links)
        self.assertIn("虚构教学", tree.text_content())
        for link in links:
            self.assertTrue((out / link).resolve().is_relative_to(out))
            self.assertTrue((out / link).is_file())

    def test_cli_from_another_directory_preserves_previous_runs(self):
        old = self.base / "competition-demo"
        old.mkdir()
        (old / "draft.docx").write_bytes(b"keep")
        result = subprocess.run([sys.executable, "-B", str(Path(demo.__file__).resolve())],
                                cwd=self.base, capture_output=True, text=True, encoding="utf-8",
                                env=dict(os.environ, PYTHONIOENCODING="utf-8"), timeout=120)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((old / "draft.docx").read_bytes(), b"keep")
        out = self.base / "competition-demo-2"
        self.assertTrue((out / "index.html").is_file())
        self.assertIn(str(out / "index.html"), result.stdout)
        self.assertIn("--offline --no-pdf", result.stdout)
        self.assertEqual(demo.new_folder(old).name, "competition-demo-3")

    def test_inside_skill_uses_sibling_and_rejects_in_tree_output(self):
        fake = self.base / "skill"
        scripts = fake / "scripts"
        scripts.mkdir(parents=True)
        with patch.object(demo, "ROOT", fake), patch.object(Path, "cwd", return_value=scripts):
            self.assertEqual(demo.new_folder(None), self.base / "competition-demo")
            with self.assertRaisesRegex(ValueError, "--out"):
                demo.new_folder(fake / "examples" / "demo")
            self.assertFalse((fake / "examples").exists())

    def test_no_cjk_font_uses_english_figure_labels(self):
        with patch("generate_diagrams.configure_cjk_font"), \
                patch.dict("generate_diagrams.plt.rcParams", {"font.sans-serif": ["DejaVu Sans"]}):
            job, fallback = demo.demo_input(demo.EXAMPLE.read_bytes())
        self.assertTrue(fallback)
        diagram, = [b for b in job["project"]["blocks"] if b["type"] == "diagram"]
        for layer in diagram["spec"]["layers"]:
            self.assertTrue(layer["name"].isascii() and layer["desc"].isascii())


if __name__ == "__main__":
    unittest.main()
