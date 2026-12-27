"""Publishing boundaries and local excerpt checks. No downloaded works needed."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "scripts"))
import build_trial
from case_reports import report_file


class TrialTests(unittest.TestCase):
    def test_public_index_matches_reviewed_metadata_and_csp(self):
        html = (ROOT / "docs/index.html").read_text(encoding="utf-8")
        snippet, = re.findall('<script id="records" type="application/json">(.*?)</script>', html, re.S)
        published = json.loads(snippet)
        self.assertEqual(published, list(build_trial.cases()))
        self.assertTrue(published)
        self.assertFalse(any(set(r) - set(build_trial.FIELDS) - {"page", "proof_url", "url", "topics"}
                             for r in published))
        self.assertTrue(all(not r.get("url") for r in published if r["kind"] in {"speech", "excerpt"}))
        self.assertIn("default-src 'none'", html)
        for tag in ("script", "style"):
            block, = re.findall(f"<{tag}>(.*?)</{tag}>", html, re.S)
            digest = b64encode(sha256(block.encode()).digest()).decode()
            self.assertIn(f"{tag}-src 'sha256-{digest}'", html)

    def test_index_matches_readme_and_preserves_supplement_pairs(self):
        rows = list(build_trial.cases())
        groups = {}
        for row in rows:
            identity = tuple(row.get(k) for k in ("event", "year", "school", "title"))
            groups.setdefault(identity, set()).add(row["kind"])
        self.assertEqual(len({r["key"] for r in rows}), len(rows))
        self.assertIn({"excerpt", "deck"}, groups.values())
        self.assertIn({"fulltext", "deck"}, groups.values())
        for name, project_unit, record_unit in (("README.md", "个项目", "条公开资料"),
                                                ("README.en.md", "projects", "records")):
            text = (ROOT / name).read_text(encoding="utf-8")
            self.assertIn(f"{len(groups)} {project_unit}", text)
            self.assertIn(f"{len(rows)} {record_unit}", text)

    def test_brand_and_public_examples_are_built(self):
        from brand import banner, illustration
        from xml.etree import ElementTree
        page = (ROOT / "docs/index.html").read_text(encoding="utf-8")
        self.assertIn(illustration(), page)
        self.assertNotIn("@FIGURE@", page)
        for name, en, mobile in (("masthead", False, False), ("masthead-mobile", False, True),
                                  ("masthead-en", True, False)):
            text = (ROOT / "assets" / (name + ".svg")).read_text(encoding="utf-8")
            self.assertEqual(text, banner(en, mobile))
            ElementTree.fromstring(text)
        for path in ("README.md", "README.en.md"):
            readme = (ROOT / path).read_text(encoding="utf-8")
            for fragment in re.findall(r"github\.io/write-competition-application/#([a-z]+)", readme):
                self.assertIn(fragment + ":[", page)

    def test_no_private_schemes(self):
        for link in ("javascript:alert(0)", "file:///a", "http://example.org", "https://a@x.org/",
                     "https://example.org:8080", "https://bad\\x"):
            self.assertEqual(build_trial.link(link), "")

    def test_extract_only_the_reviewed_paragraphs_and_preserve_order(self):
        a, b, skip = "第一段" * 30, "第二段" * 30, "无关" * 40
        raw = f"<p>{a}</p><p>{skip}</p><p>{b}</p>".encode()
        text = a + "\n\n[…]\n\n" + b
        def digest(s):
            return sha256(s.encode()).hexdigest()
        row = {"kind": "showcase", "verified": True, "page": "https://example.org/case"}
        with tempfile.TemporaryDirectory() as directory, patch("case_reports.fetch_bytes", return_value=(raw, "")):
            root, cache = Path(directory), {}
            with self.assertRaises(ValueError):
                report_file(root, row, digest(text), cache, False, False, [digest(b), digest(a)])
            report_file(root, row, digest(text), cache, False, False, [digest(a), digest(b)])
            self.assertEqual((root / row["path"]).read_bytes(), text.encode())
