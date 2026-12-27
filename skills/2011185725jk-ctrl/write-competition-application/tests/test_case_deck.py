"""Synthetic, offline deck checks with the same validation as downloaded files."""
from io import BytesIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from case_deck import profile_deck
from material_download import store_file


def pptx(order=(3, 1, 2, 4), hidden="PrivateSpeaker"):
    stream = BytesIO()
    rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    package = "http://schemas.openxmlformats.org/package/2006/relationships"
    ns = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
    with ZipFile(stream, "w") as z:
        z.writestr("[Content_Types].xml", '<Types><Override PartName="/ppt/presentation.xml" '
                   'ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/></Types>')
        z.writestr("_rels/.rels", f'<Relationships xmlns="{package}"><Relationship Id="main" '
                   f'Type="{rel}/officeDocument" Target="ppt/presentation.xml"/></Relationships>')
        ids = ''.join(f'<p:sldId id="{300+i}" r:id="r{i}"/>' for i in order)
        z.writestr("ppt/presentation.xml", f'<p:presentation {ns} xmlns:r="{rel}"><p:sldIdLst>'
                   f'{ids}</p:sldIdLst></p:presentation>')
        links = ''.join(f'<Relationship Id="r{i}" Type="{rel}/slide" Target="slides/slide{i}.xml"/>'
                        for i in range(1, 5))
        z.writestr("ppt/_rels/presentation.xml.rels", f'<Relationships xmlns="{package}">{links}</Relationships>')
        for i, text in enumerate(("行业痛点与机器人需求", "实测对照与机器人测试", "SecretTitle", hidden), 1):
            drawing = '<p:pic/><c:chart/><a:tbl/>' if i == 2 else ''
            z.writestr(f"ppt/slides/slide{i}.xml", f'<p:sld {ns} xmlns:a="urn:a" xmlns:c="urn:c" '
                       f'show="{int(i != 4)}"><p:cSld><p:spTree><a:p><a:r><a:t>{text}</a:t></a:r></a:p>'
                       f'{drawing}</p:spTree></p:cSld></p:sld>')
        z.writestr("ppt/notesSlides/notesSlide1.xml", "<note>PrivateNotes</note>")
    return stream.getvalue()


class DeckTests(unittest.TestCase):
    def read(self, data):
        with TemporaryDirectory() as root:
            path = Path(store_file(data, Path(root), "winner")["path"])
            info = profile_deck(path)
            self.assertEqual(path.read_bytes(), data)
            return info

    def test_presentation_order_density_and_privacy(self):
        report = self.read(pptx())
        self.assertTrue(report["usable"])
        self.assertEqual(report["slides"], 4)
        self.assertEqual(report["terms"], ["机器人"])
        pages = report["outline"]
        self.assertEqual([p["role"] for p in pages[:3]], ["封面", "问题与需求", "验证与证据"])
        self.assertTrue(pages[3]["hidden"])
        self.assertEqual([pages[2][k] for k in ("images", "charts", "tables")], [1, 1, 1])
        self.assertIn("对照", pages[2]["evidence"])
        self.assertEqual(len(report["text_sha256"]), 64)
        self.assertEqual(report["text_sha256"], self.read(pptx(hidden="Changed"))["text_sha256"])
        self.assertNotEqual(report["text_sha256"], self.read(pptx((1, 3, 2, 4)))["text_sha256"])
        for fragment in ("SecretTitle", "PrivateNotes", "PrivateSpeaker", "行业痛点与机器人需求"):
            self.assertNotIn(fragment, json.dumps(report, ensure_ascii=False))

    def test_missing_slide_or_unknown_input(self):
        self.assertEqual(self.read(pptx((1, 5)))["reasons"], ["unreadable_pptx"])
        self.assertEqual(profile_deck(Path("unused.docx"))["reasons"], ["unsupported_format"])

    def test_pdf_text_and_images(self):
        with pymupdf.open() as doc:
            for line in ("SecretTitle solar power", "Solution for solar power and remote sites",
                         "Testing results versus baseline values in pilot study"):
                doc.new_page().insert_text((70, 90), line)
            report = self.read(doc.tobytes())
        self.assertTrue(report["usable"])
        self.assertEqual(report["terms"], ["光伏"])
        self.assertEqual(report["outline"][-1]["role"], "验证与证据")
        self.assertFalse(report["outline"][1]["charts_known"])
        self.assertNotIn("SecretTitle", json.dumps(report))

    def test_scan_requires_review(self):
        with pymupdf.open() as doc:
            pix = pymupdf.Pixmap(pymupdf.csRGB, pymupdf.IRect(0, 0, 10, 10), False)
            pix.clear_with(255)
            for _ in range(3):
                page = doc.new_page()
                page.insert_image(page.rect, pixmap=pix)
            report = self.read(doc.tobytes())
        self.assertFalse(report["usable"])
        self.assertEqual(report["review_slides"], [1, 2, 3])
        self.assertIn("likely_scanned", report["reasons"])
        self.assertEqual(report["outline"][1]["images"], 1)
        self.assertFalse(report["text_sha256"])


if __name__ == "__main__":
    unittest.main()
