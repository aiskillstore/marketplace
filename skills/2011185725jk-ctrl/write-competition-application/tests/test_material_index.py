"""Offline rendering checks for the local download index."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import quote

from lxml import html

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from material_index import write_index


class MaterialIndex(unittest.TestCase):
    def render(self, **data):
        area = TemporaryDirectory()
        self.addCleanup(area.cleanup)
        out = Path(area.name)
        write_index(out, data)
        return html.fromstring((out / "index.html").read_text(encoding="utf-8"))

    def test_local_assets_outputs_and_sections(self):
        doc = self.render(files=[
            {"role":"image", "id":"x", "path":"图片/现场 1.jpg", "preview":"preview/img.png",
             "title":"桥梁", "source":"拍摄者", "eligible":True, "width":1800, "height":900},
            {"role":"image", "id":"y", "path":"images/y.jpg", "eligible":True},
            {"role":"image", "id":"z", "path":"images/z.jpg"},
            {"role":"winner", "id":"a", "path":"work.pdf", "pages":8, "year":2024},
            {"role":"template", "id":"b", "path":"form.docx", "page":"https://example.org/form?a=1&b=2"},
        ], placements=[{"id":"x", "section":"结构方案"}], outputs=["draft.pdf", "manifest.json"])
        self.assertEqual(len(doc.xpath("//article")), 5)
        self.assertEqual(doc.xpath("//img/@src"), ["preview/img.png", "images/y.jpg", "images/z.jpg"])
        links = doc.xpath("//a/@href")
        self.assertIn(quote("图片/现场 1.jpg"), links)
        self.assertIn("https://example.org/form?a=1&b=2", links)
        self.assertIn("manifest.json", links)
        for clue in ("结构方案", "已配图", "候选配图", "仅供核对", "拍摄者", "8 页", "作品参考", "模板"):
            self.assertIn(clue, doc.text_content())

    def test_no_remote_load_or_active_markup(self):
        payload = '"><script>alert("x")</script><img src="https://example.org/p.png">'
        bad = ["../outside.png", "a/../../b.png", r"..\private.png", "%2e%2e/private.png",
               "/absolute.png", "file:///secret.png", "javascript:alert(1)", "//external.test/media.png",
               "https://user:pass@example.org/img.png", "http://external.test/", "data:text/html,xx"]
        doc = self.render(language="en", files=[{"role":"image","title":payload, "source":payload, "page":url,
                                               "path":url, "preview":url} for url in bad],
                          outputs=bad, issues=[{"stage":"download", "reason":payload}])
        self.assertFalse(doc.xpath("//script|//iframe|//link|//img|//base|//object"))
        self.assertTrue(all(a.startswith("#") for a in doc.xpath("//a/@href")))
        self.assertIn(payload, doc.text_content())
        self.assertIn("Needs review", doc.text_content())
        self.assertIn("Review only", doc.text_content())

    def test_empty(self):
        doc = self.render(language="en")
        self.assertEqual(doc.attrib["lang"], "en")
        self.assertIn("No material files saved", doc.text_content())


if __name__ == "__main__":
    unittest.main()
