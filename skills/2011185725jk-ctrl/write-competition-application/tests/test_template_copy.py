"""Offline checks for approved Word templates and figure slots."""
import hashlib
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

from docx import Document
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from template_copy import fill_template


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class TemplateCopy(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.out = self.base / "out"
        self.out.mkdir()
        self.original = self.out / "sample.docx"
        self.mapping = self.base / "map.json"
        self.mapping.write_text(json.dumps({"replacements":{"name":"Demo"}}), encoding="utf-8")
        self.image = self.out / "picture.png"
        Image.new("RGB", (300, 600), "green").save(self.image)
        self.doc = Document()
        p = self.doc.add_paragraph()
        p.add_run("Title ").bold = True
        p.add_run("{{na").italic = True
        p.add_run("me}}")
        self.slot = self.doc.add_paragraph("{{photo}}")
        self.doc.add_table(rows=1, cols=1).cell(0,0).text = "Preserve"
        self.refresh()

    def refresh(self):
        self.doc.save(self.original)
        self.files = [{"role":"template", "format":"docx", "path":self.original.name,
                       "sha256":digest(self.original)},
                      {"role":"image","id":"img","path":self.image.name,"sha256":digest(self.image),
                       "eligible":True,"width":300,"height":600,"caption":"Diagram","source":"Credits"}]
        self.config = {"sha256":digest(self.original), "mapping":"map.json",
                       "figures":[{"id":"img","placeholder":"{{photo}}","width_cm":7,"max_height_cm":8}]}

    def fill(self):
        return fill_template(self.out, self.files, self.config, self.base)

    def reject(self):
        with self.assertRaises((ValueError, OSError)):
            self.fill()
        self.assertFalse((self.out / "filled.docx").exists())

    def test_round_trip_and_no_overwrite(self):
        result = self.fill()
        self.assertEqual(result.name, "filled.docx")
        d = Document(result)
        self.assertEqual(d.paragraphs[0].text, "Title Demo")
        self.assertTrue(d.paragraphs[0].runs[0].bold)
        self.assertTrue(d.paragraphs[0].runs[1].italic)
        self.assertEqual(d.paragraphs[1].text, "\nDiagram\nCredits")
        self.assertAlmostEqual(d.inline_shapes[0].width.cm, 4)
        self.assertAlmostEqual(d.inline_shapes[0].height.cm, 8)
        self.assertEqual(d.tables[0].cell(0,0).text, "Preserve")
        self.assertEqual(self.config["sha256"], digest(self.original))
        with self.assertRaises(FileExistsError):
            self.fill()

    def test_cell_slot(self):
        self.slot.text = ""
        self.doc.tables[0].cell(0,0).text = "{{photo}}"
        self.refresh()
        d = Document(self.fill())
        self.assertEqual(d.tables[0].cell(0,0).text, "\nDiagram\nCredits")

    def test_text_only_and_explicit_location(self):
        self.slot.text = ""
        self.refresh()
        del self.config["figures"]
        self.mapping.write_text(json.dumps({"replacements":{"name":"Test"},
                                            "paragraphs":{"document:p[2]":"Two\nLines"}}), encoding="utf-8")
        self.assertEqual(Document(self.fill()).paragraphs[1].text, "Two\nLines")

    def test_changed_image_or_template(self):
        self.files[-1]["eligible"] = False
        self.reject()
        self.files[-1]["eligible"] = True
        self.files.append(self.files[-1])
        self.reject()
        self.files.pop()
        self.image.write_bytes(b"changed")
        self.reject()
        self.original.write_bytes(b"changed")
        self.reject()

    def test_invalid_mappings(self):
        for mapping in ('{}','{"replacements":{"name":"a","name":"b"}}',
                        '{"replacements":{"name":"a","photo":"b"}}',
                        '{"replacements":{"name":"a","unknown":"b"}}',
                        '{"replacements":{"name":"a"},"paragraphs":{"document:p[99]":"z"}}'):
            self.mapping.write_text(mapping, encoding="utf-8")
            self.reject()
        self.config["mapping"] = "../map.json"
        self.reject()

    def test_slot_bounds_and_duplicates(self):
        for value in (1000, 0, -1, True):
            self.config["figures"][0]["width_cm"] = value
            self.reject()
        for text in ("", "Prefix {{photo}}", "{{photo}}{{photo}}", "{{unresolved}}", "{{photo"):
            self.slot.text = text
            self.refresh()
            self.reject()
