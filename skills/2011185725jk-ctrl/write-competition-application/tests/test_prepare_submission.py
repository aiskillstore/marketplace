"""Offline end-to-end checks. Use only synthetic documents and mocked HTTPS responses."""
from io import BytesIO
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from docx import Document
from PIL import Image
import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import prepare_submission as app
from collect_materials import export_html


class Production(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.out = self.root / "first"
        self.job = self.root / "job.json"
        self.article = self.root / "article.md"
        self.article.write_text("# 城市热岛\n观察绿地附近的气温变化。\n## 本团队实测\n城市热岛观测。", encoding="utf-8")
        self.photo = self.root / "photo.png"
        Image.new("RGB", (1700, 980), "teal").save(self.photo)
        self.data = {"project": "article.md", "layout": {"aliases": {"城市热岛": ["urban heat island"]}},
                     "images": [{"path": "photo.png", "source": "Local demo", "cleared": True,
                                 "title": "Urban heat island"}],
                     "required": ["image"], "require_placement": True}

    def save(self):
        self.job.write_text(json.dumps(self.data), encoding="utf-8")

    def test_local_markdown_repeat_and_digest_guard(self):
        self.save()
        with patch("acquire_materials.fetch_bytes", side_effect=AssertionError("network")):
            result = app.run(self.job, self.out, offline=True, render=False)
            self.assertEqual([p["section"] for p in result["placements"]], ["城市热岛"])
            self.assertEqual(len(Document(self.out / "draft.docx").inline_shapes), 1)
            with self.assertRaises(ValueError):
                app.run(self.job, self.out, offline=True)
            uid = result["files"][0]["id"]
            self.data.update(review={uid: {"caption": "复核图", "exclude": True}})
            self.save()
            second = app.run(self.job, self.root / "second", reuse_path=self.out / "manifest.json", render=False)
            self.assertTrue(second["incomplete"])
            self.assertFalse(second["placements"])
            (self.out / result["files"][0]["path"]).write_bytes(b"tampered")
            with self.assertRaisesRegex(ValueError, "changed"):
                app.run(self.job, self.root / "third", reuse_path=self.out / "manifest.json")

    def test_page_to_files_to_docx(self):
        home = "https://contest.example"
        template = BytesIO()
        doc = Document()
        doc.add_paragraph("{{name}}")
        doc.save(template)
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text((60, 60), "Synthetic winner")
            winner = pdf.tobytes()
        src = "https://commons.wikimedia.org/wiki/File:Heat.png"
        lic = "https://creativecommons.org/licenses/by/4.0"
        row = {"kind": "image", "title": "Urban heat island", "page": src,
               "asset_url": "https://upload.wikimedia.org/Heat.png",
               "author": "Author", "license": "CC BY 4.0", "license_url": lic}
        resources = {home + "/work.pdf": winner, home + "/form.docx": template.getvalue(),
                     row["asset_url"]: self.photo.read_bytes()}
        html = b'<a href="work.pdf">Winning paper</a><a href="form.docx">Entry form</a>'
        del self.data["images"]
        self.data.update(public_queries=["urban heat island"], organizer_pages=[home + "/year/../index.html"],
                         required=["winner", "image", "template"])
        self.save()
        with patch("source_files.fetch_bytes", return_value=(html, home + "/index.html")), \
                patch("acquire_materials.fetch_bytes", side_effect=lambda url, hosts: (resources[url], url)), \
                patch("acquire_materials.collect", return_value=([row], [], [])) as search:
            result = app.run(self.job, self.out, render=False)
        self.assertEqual(search.call_args.args[1], ["urban heat island"])
        self.assertEqual(len(result["placements"]), 1)
        self.assertFalse(result["issues"])
        for item in result["files"]:
            self.assertEqual((self.out / item["path"]).read_bytes(), resources[item["url"]])
        with ZipFile(self.out / "draft.docx") as doc:
            for url in [src, lic]:
                self.assertIn(url.encode(), doc.read("word/_rels/document.xml.rels"))
            self.assertNotIn(b"work.pdf", doc.read("word/document.xml"))
            self.assertNotIn(b"https://", doc.read("word/document.xml"))
        cached = next(f for f in result["files"] if f["role"] == "template")
        self.data["template_fill"] = {"sha256": cached["sha256"], "mapping": "fill.json"}
        self.save()
        (self.root / "fill.json").write_text('{"replacements":{"name":"Test"}}', encoding="utf-8")
        out = self.root / "form"
        app.run(self.job, out, reuse_path=self.out / "manifest.json")
        self.assertEqual(Document(out / "filled.docx").paragraphs[0].text, "Test")
        self.assertFalse((out / "draft.docx").exists())
        self.assertEqual((out / cached["path"]).read_bytes(), template.getvalue())

    def test_template_year_filter_rejects_unknown_or_stale(self):
        doc = Document()
        doc.add_paragraph("Old form")
        doc.save(self.root / "old.docx")
        self.data.update(documents=[{"role": "template", "path": "old.docx", "year": "2025"},
                                    {"role": "template", "path": "old.docx"}],
                         template_years=["2026"], required=["template"])
        self.save()
        result = app.run(self.job, self.out, offline=True, materials_only=True)
        self.assertEqual(result["skipped"]["template_year_unmatched_or_unknown"], 2)
        self.assertTrue(result["incomplete"])
        self.assertFalse((self.out / "files/template").exists())

    def test_failed_render_still_gives_files(self):
        self.save()
        with patch.object(app, "export_with_libreoffice", return_value=False), \
                patch.object(app, "export_with_word_com", return_value=(False, "")):
            result = app.run(self.job, self.out, offline=True)
        self.assertTrue(result["incomplete"])
        self.assertTrue((self.out / "index.html").exists())
        self.assertTrue((self.out / "draft.docx").exists())
        self.assertNotIn("draft.pdf", result["outputs"])

    def test_html_favorites_keep_only_public_originals(self):
        page = self.root / "favorites.html"
        photo = "https://upload.wikimedia.org/file.jpg"
        rows = [{"kind": "image", "asset_url": photo}, {"kind": "image", "asset_url": photo + "?token=sensitive"}]
        export_html({"candidates": rows, "errors": [], "created_utc": "2026-01-01"}, page)
        text = page.read_text(encoding="utf-8")
        self.assertIn(photo, text)
        self.assertNotIn("sensitive", text)


if __name__ == "__main__":
    unittest.main()
