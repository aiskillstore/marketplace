"""Offline regression tests with generated, non-project fixtures."""
import csv
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from docx import Document
from PIL import Image
import pymupdf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from audit_docx_layout import audit_docx
from build_docx import build_document
from find_public_images import candidates, openverse
from pdf_utils import render_pdf_to_pngs


def save(path, data):
    path.write_text(json.dumps(data), encoding="utf-8")


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def run(script, *args, code=0):
    result = subprocess.run([sys.executable, "-X", "utf8", ROOT/"scripts"/script, *args],
                            capture_output=True, encoding="utf-8", timeout=90)
    if result.returncode != code:
        raise AssertionError(result.stderr + result.stdout)
    return result.stdout


class Workspace(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.doc = self.folder / "draft.docx"
        self.pdf = self.folder / "proof.pdf"
        doc = Document()
        doc.add_paragraph("One trial")
        doc.save(self.doc)
        with pymupdf.open() as pdf:
            pdf.new_page().insert_text((80, 100), "One trial")
            pdf.save(self.pdf)

    def png(self, name="trial.png", size=(300,150)):
        path = self.folder / name
        Image.new("RGB", size, "navy").save(path)
        return path


class Checks(Workspace):
    def setUp(self):
        super().setUp()
        d = self.folder
        run("init_workspace.py", d, "--track", "A", "--stage", "local", "--edition", "1", "--competition", "Test")
        self.brief = d/"project-brief.json"
        self.ledger = d/"evidence-ledger.json"
        self.status = d/"review-status.json"
        brief = load(self.brief)
        brief["anonymous_review"] = False
        save(self.brief, brief)
        self.evidence = d/"data.txt"
        self.evidence.write_text("One trial", encoding="utf-8")
        save(self.ledger, {"facts":[{"id":"F1","statement":"One trial","status":"verified",
                                    "evidence_files":["data.txt#1"]}]})
        with (d/"requirements-matrix.csv").open("a",newline="",encoding="utf-8") as f:
            csv.writer(f).writerow(["R1","length","one page","pdf","yes","","notice p1","done",""])
        with (d/"review-map.csv").open("a",newline="",encoding="utf-8") as f:
            csv.writer(f).writerow(["J1","official","Test evidence","10","rubric p1","p1",
                                    "One trial","F1","Repeated?","supported"])

    def validate(self, code=2, *options):
        result = run("validate_application.py", self.doc, "--workspace", self.folder, "--pdf", self.pdf,
                     "--visual-review", "passed", "--final", *options, code=code)
        return json.loads(result)

    def reviewed(self):
        report = self.validate()
        self.assertTrue(report["passed"])
        self.assertFalse(report["submission_ready"])
        state = load(self.status)
        for k in ("visual_review","numeric_consistency_review","policy_compliance_review","content_review"):
            state[k] = "passed"
        state["review_fingerprint"] = report["metrics"]["review_fingerprint"]
        save(self.status,state)
        self.assertTrue(self.validate(0)["submission_ready"])

    def test_replacing_evidence_requires_review(self):
        self.reviewed()
        self.evidence.write_text("Two trials",encoding="utf-8")
        self.assertFalse(self.validate()["submission_ready"])

    def test_different_draft_requires_review(self):
        self.reviewed()
        d = Document(self.doc)
        d.add_paragraph("Additional claim")
        d.save(self.doc)
        self.assertFalse(self.validate()["submission_ready"])

    def test_empty_workspace_never_ready(self):
        raw = json.loads(run("validate_application.py", self.doc, "--visual-review", "passed"))
        self.assertFalse(raw["submission_ready"])

    def test_old_demo_is_rejected(self):
        build_document(load(ROOT/"examples"/"sample-build-spec.json"),self.doc,self.folder)
        self.assertFalse(self.validate()["passed"])

    def test_missing_file_and_unknown_reference(self):
        self.evidence.unlink()
        self.assertFalse(self.validate()["passed"])
        save(self.ledger,{"facts":[{"id":"F2","statement":"test","status":"user_provided"}]})
        self.assertFalse(self.validate()["passed"])

    def test_unknown_flag_and_status(self):
        rules = self.folder/"requirements-matrix.csv"
        rules.write_text(rules.read_text(encoding="utf-8-sig").replace("yes","yees"), encoding="utf-8")
        self.assertFalse(self.validate()["passed"])
        save(self.ledger,{"facts":[{"id":"F1","statement":"test","status":"verifed"}]})
        self.assertGreaterEqual(len(self.validate()["errors"]),2)

    def test_portal_includes_spaces_and_punctuation(self):
        path = self.folder/"06_compliance"/"portal-fields.json"
        save(path,{"fields":[{"label":"intro","text":"甲 乙。","max_chars":3}]})
        report = self.validate()
        self.assertFalse(report["passed"])
        self.assertEqual(report["metrics"]["portal_fields"][0]["actual"],4)

    def test_byte_limit_not_rounded(self):
        brief = load(self.brief)
        brief["constraints"]["max_mb"] = (self.doc.stat().st_size-1)/1024**2
        save(self.brief,brief)
        self.assertFalse(self.validate()["passed"])

    def test_anonymous_alt_text(self):
        d = Document(self.doc)
        d.add_picture(str(self.png()))._inline.docPr.set("descr","测试 大 学")
        d.save(self.doc)
        brief = load(self.brief)
        brief["anonymous_review"] = True
        brief["constraints"]["forbidden_terms"] = ["测试大学"]
        save(self.brief,brief)
        self.assertFalse(self.validate()["passed"])


class Visuals(Workspace):
    def test_placed_ppi_and_native_pair(self):
        a, b = self.png(), self.png("second.png",(400,400))
        spec = {"blocks":[{"type":"figure_pair","items":[{"path":a.name},{"path":b.name}],
                           "caption":"Comparison","depth":True}]}
        build_document(spec,self.doc,self.folder)
        shapes = Document(self.doc).inline_shapes
        self.assertEqual(len(shapes),2)
        self.assertEqual(shapes[0].height,shapes[1].height)
        audit = audit_docx(self.doc,20)["metrics"]["pictures"]
        self.assertLess(audit[0]["effective_ppi"],150)
        self.assertFalse(any(i["aspect_warning"] for i in audit))
        with ZipFile(self.doc) as z:
            self.assertIn(b"outerShdw", z.read("word/document.xml"))

    def test_template_preserves_runs_and_linebreaks(self):
        d = Document()
        p = d.add_paragraph()
        p.add_run("Name: ").bold = True
        p.add_run("{{na").italic = True
        p.add_run("me}} and {{year}}").underline = True
        d.save(self.doc)
        original = self.doc.read_bytes()
        mapping = self.folder/"map.json"
        save(mapping,{"replacements":{"name":"First\nSecond","year":"2026"}})
        output = self.folder/"filled.docx"
        run("fill_docx.py", self.doc, output, "--mapping", mapping)
        filled = Document(output).paragraphs[0]
        self.assertEqual(filled.text,"Name: First\nSecond and 2026")
        self.assertTrue(filled.runs[0].bold)
        self.assertTrue(filled.runs[1].italic)
        self.assertTrue(filled.runs[2].underline)
        self.assertEqual(self.doc.read_bytes(),original)

    def test_long_document(self):
        other = self.folder/"long.pdf"
        with pymupdf.open() as pdf:
            for i in range(61):
                pdf.new_page(width=40,height=40)
            pdf.save(other)
        self.assertEqual(len(render_pdf_to_pngs(other,self.folder/"png",dpi=72)),61)

    def test_image_index_and_caption(self):
        image = self.png()
        d = Document()
        d.add_picture(str(image))
        d.add_paragraph("光源布局")
        d.save(self.doc)
        out = self.folder/"index"
        run("visual_library.py", self.folder, "--out", out)
        items = load(out/"visuals.json")["items"]
        self.assertEqual(len(items),2)
        run("visual_library.py","--out",out,"--query","光源")
        hits = load(out/"matches.json")["items"]
        self.assertEqual(len(hits),1)
        self.assertEqual(len(hits[0]["sources"]),2)
        tags = self.folder/"tags.json"
        save(tags,{hits[0]["id"]:["灯条"]})
        run("visual_library.py","--out",out,"--query","灯条","--tags",tags)
        self.assertEqual(load(out/"matches.json")["hit_count"],1)

    def test_catalog_provenance(self):
        result = openverse({"results":[{"width":50},{"width":1200,"url":"asset",
                              "foreign_landing_url":"origin","license":"by"}]},800)
        self.assertEqual([(r["page"],r["review"]) for r in result],[("origin","pending")])
        info = {"mime":"image/png","width":900,"height":400,"descriptionurl":"page","url":"file",
                "extmetadata":{"Artist":{"value":"<b>author</b>"}}}
        payload = {"query":{"pages":[{"title":"example","imageinfo":[info]}]}}
        self.assertEqual(candidates(payload,800)[0]["author"],"author")
        with self.assertRaises(ValueError):
            candidates({"error":{"info":"busy"}},800)

    def test_invalid_quadrant_and_unknown_blocks(self):
        from generate_diagrams import generate_diagram
        with self.assertRaises(ValueError):
            generate_diagram({"kind":"quadrant_matrix"},self.folder/"q.png")
        with self.assertRaises(ValueError):
            build_document({"blocks":[{"type":"unknown"}]},self.doc,self.folder)


if __name__ == "__main__":
    unittest.main()
