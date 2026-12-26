"""Synthetic offline checks for visual search and source links."""
import io
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from docx import Document
from PIL import Image
import pymupdf

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
from visual_library import compact, group_previews, rank_images, sheets


def row(uid, file, *, width=900, context="", location="original", ocr=""):
    return {"id": uid, "width": width, "height": 400, "ocr": ocr,
            "sources": [{"file": file, "context": context, "location": location}]}


class LocalSearch(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.out = self.root / "index"

    def invoke(self, *args):
        result = subprocess.run([sys.executable, "-X", "utf8", SCRIPTS / "visual_library.py",
                                 "--out", self.out, *args], capture_output=True, encoding="utf-8", timeout=45)
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        name = "matches.json" if "--query" in args else "visuals.json"
        return json.loads((self.out / name).read_text(encoding="utf-8"))

    def test_multilingual_fields(self):
        self.assertEqual(compact("Ｄ É F I"), compact("defi"))
        self.assertEqual(compact("İstanbul"), compact("istanbul"))
        self.assertNotEqual(compact("か"), compact("が"))
        self.assertNotEqual(compact("पानी"), compact("पन"))
        records = [row("a", "São Paulo.png", context="晴天 试验", ocr="ＳＥＮＳＯＲ"),
                   row("b", "sao-paulo.png", ocr="sensor")]
        result = rank_images(records, {"a": ["ação"]}, ["acao", "晴天试验", "sensor", "sao"], match="all")
        self.assertEqual([hit["id"] for hit in result], ["a"])
        self.assertEqual(set(result[0]["matches"]), {"tags", "context", "filename", "ocr"})
        self.assertEqual(rank_images(records, {}, ["sensor"], exclude=["são"]), [])

    def test_relevance_resolution_and_source_filters(self):
        records = [row("a", "sensor.png", width=2000), row("b", "sensor.pdf", width=2200, location="page=1"),
                   row("c", "sensor.png", context="光源", width=100), row("d", "sensor.png", width=800)]
        hits = rank_images(records, {}, ["sensor", "光源"])
        self.assertEqual([r["id"] for r in hits], ["c", "a", "d", "b"])
        selected = rank_images(records, {}, ["sensor"], min_width=1000, source_type="image")
        self.assertEqual([r["id"] for r in selected], ["a"])
        self.assertEqual(rank_images(records, {}, ["sensor"], source_type="page")[0]["id"], "b")

    def test_docx_alt_text_and_combined_cli_filters(self):
        d = Document()
        for title, color in [("Éclairage école", "red"), ("Éclairage extérieur", "navy")]:
            stream = io.BytesIO()
            Image.new("RGB", (160, 80), color).save(stream, "PNG")
            d.add_picture(stream)._inline.docPr.set("descr", title)
        path = self.root / "capteurs.docx"
        d.save(path)
        self.invoke(path)
        result = self.invoke("--query", "capteurs", "eclairage", "--match", "all",
                             "--exclude", "ecole", "--min-width", "100", "--source-type", "image")
        self.assertEqual(result["hit_count"], 1)
        self.assertIn("extérieur", result["items"][0]["sources"][0]["context"])

    def test_scan_duplicates_preserve_both_sources(self):
        path = self.root / "scan.pdf"
        data = io.BytesIO()
        Image.new("RGB", (640, 480), "olive").save(data, "PNG")
        with pymupdf.open() as doc:
            page = doc.new_page(width=320, height=240)
            page.insert_image(page.rect, stream=data.getvalue())
            doc.save(path)
        self.invoke(path)
        results = self.invoke("--query", "scan")
        self.assertEqual(results["distinct_previews"], 1)
        hit = results["items"][0]
        locations = {s["location"] for candidate in [hit, *hit.get("same_preview", [])]
                     for s in candidate["sources"]}
        self.assertIn("page=1", locations)
        self.assertTrue(any("xref=" in loc for loc in locations))
        # A visually changed figure must not be dropped on the basis of filename alone.
        self.assertEqual(len(group_previews([row("a", "scan.pdf"), row("b", "scan.pdf")])), 2)

    def test_index_path_scope_and_tag_validation(self):
        with self.assertRaises(ValueError):
            sheets(self.out, [{"preview": "../unrelated.png"}], "match")
        with self.assertRaises(ValueError):
            rank_images([row("a", "x.png")], {"a": {"mistake": "x"}}, ["x"])


if __name__ == "__main__":
    unittest.main()
