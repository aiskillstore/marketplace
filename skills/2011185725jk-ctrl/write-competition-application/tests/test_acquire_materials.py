"""Exercise acquisition with synthetic bytes. The network boundary is mocked throughout."""
from io import BytesIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from docx import Document
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import acquire_materials as acq

BY = "https://creativecommons.org/licenses/by/4.0"
COMMONS = {"kind": "image", "title": "Urban heat", "provider": "commons", "author": "A. Name",
           "page": "https://commons.wikimedia.org/wiki/File:Urban_heat.png",
           "asset_url": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Urban_heat.png",
           "license": "CC BY 4.0", "license_url": BY}


def png(color="navy", size=(120, 65)):
    stream = BytesIO()
    Image.new("RGB", size, color).save(stream, format="PNG")
    return stream.getvalue()


class Acquire(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.out = self.base / "result"
        self.report = dict(files=[], issues=[], outputs=[])
        self.fetch = self.enter_patch("fetch_bytes")
        self.discover = self.enter_patch("discover")
        self.discover.return_value = [], []
        self.fetch.side_effect = lambda url, hosts: (png(), url)

    def enter_patch(self, name):
        mock = patch.object(acq, name)
        self.addCleanup(mock.stop)
        return mock.start()

    def acquire(self, catalog=None, offline=False, **job):
        if catalog is not None:
            (self.base / "hits.json").write_text(json.dumps({"candidates": catalog}), encoding="utf-8")
            job.setdefault("catalogs", []).append("hits.json")
        acq.acquire({"short_edge": 50, "long_edge": 100, **job}, self.base, self.out, self.report,
                    {"title": "Urban heat"}, offline)
        return self.report["files"]

    def test_dedup_before_saving_and_document_failures(self):
        doc = Document()
        doc.add_paragraph("Synthetic example")
        doc.save(self.base / "sample.docx")
        (self.base / "same.docx").write_bytes((self.base / "sample.docx").read_bytes())
        files = self.acquire(offline=True, documents=[
            {"role": "winner", "path": "private-document.docx"}, {"role": "mistake"},
            {"role": "template", "path": "sample.docx"}, {"role": "winner", "path": "same.docx"}])
        self.assertEqual(len(files), 1)
        self.assertEqual(files[0]["other_sources"][0]["role"], "winner")
        self.assertEqual(len(list(self.out.rglob("*.docx"))), 1)
        self.assertEqual(len(self.report["issues"]), 2)
        self.assertNotIn("private-document", json.dumps(self.report))
        self.fetch.assert_not_called()

    def test_public_provenance_and_provider_aliases(self):
        original = dict(COMMONS, asset_url=COMMONS["asset_url"] + "?utm_source=wikimedia")
        duplicate = dict(COMMONS, provider="openverse", license="by", license_url=BY+"/",
                         page="https://commons.wikimedia.org/w/index.php?curid=1234")
        public = dict(COMMONS, license="Public domain", license_url="",
                      page=COMMONS["page"].replace("heat", "heat_2"),
                      asset_url=COMMONS["asset_url"].replace("heat", "heat_2"))
        self.fetch.side_effect = lambda u, h: (png("teal" if "heat_2" in u else "navy"), u)
        files = self.acquire([original, duplicate, public], catalogs=["missing-catalog.json"])
        self.assertEqual(len(files), 2)
        self.assertEqual(self.report["skipped"]["duplicate_url"], 1)
        self.assertEqual({f["license"] for f in files}, {"Public domain", "CC BY 4.0"})
        for row in files:
            self.assertTrue(row["eligible"])
            self.assertEqual(row["usage"], "background")
            self.assertIn(row["page"], row["source"])
            if row["license"] == "CC BY 4.0":
                self.assertEqual(row["license_url"].rstrip("/"), BY)
                self.assertIn(BY, row["source"])

    def test_conflict_blocks_same_url_and_merged_origins(self):
        row = dict(COMMONS, origins=[{"license": "by-nc"}])
        files = self.acquire([COMMONS, row])
        self.assertEqual(files, [])
        self.assertEqual(self.report["skipped"]["conflicting_rights"], 1)
        self.fetch.assert_not_called()

    def test_duplicate_bytes_invalidate_earlier_permissions(self):
        for name in ("a.png", "b.png"):
            (self.base / name).write_bytes(png())
        files = self.acquire(offline=True, images=[
            dict(COMMONS, path="a.png"), dict(COMMONS, path="b.png", license="by-nc")])
        self.assertEqual(len(files), 1)
        self.assertFalse(files[0]["eligible"])
        self.assertEqual(files[0]["review"], "conflicting_rights")

    def test_catalog_cannot_grant_rights_or_inject_local_or_network_paths(self):
        (self.base / "private.png").write_bytes(png())
        files = self.acquire([
            dict(COMMONS, asset_url="https://other.org/secret.png"),
            dict(COMMONS, page="https://wrong.org/page"),
            dict(COMMONS, asset_url="https://upload.wikimedia.org/different.png"),
            dict(COMMONS, path="private.png", asset_url="", cleared=True, source="my data", license=""),
            dict(COMMONS, asset_url=COMMONS["asset_url"]+"?signature=secret-key")])
        self.assertEqual(files, [])
        self.assertNotIn("secret-key", json.dumps(self.report))
        self.fetch.assert_not_called()

    def test_untrusted_discovery_cannot_expand_hosts(self):
        self.discover.return_value = ([{"role": "winner", "page": "https://bad.org/p",
                                        "url": "https://bad.org/file.pdf"}], [])
        self.acquire(organizer_pages=["https://event.org/p", "https://event.org/?token=secret-key"])
        self.fetch.assert_not_called()
        self.assertNotIn("secret-key", json.dumps(self.report))

    def test_bad_metadata_and_small_actual_file_do_not_hide_valid_local_image(self):
        (self.base / "photo.png").write_bytes(png(size=(64, 120)))
        (self.base / "small.png").write_bytes(png(size=(48, 120)))
        files = self.acquire(offline=True, images=[
            {"path":"photo.png", "width":True}, {"path":"photo.png", "license":[]},
            {"path":"small.png", "width":150, "height":150},
            {"path":"photo.png", "source":"Team record", "usage":"project", "cleared":True}])
        self.assertEqual(len(self.report["issues"]), 3)
        self.assertEqual(len(files), 1)
        self.assertEqual(files[0]["usage"], "project")
        self.assertTrue(files[0]["eligible"])

    def test_nonpositive_budgets_rejected(self):
        for key in ("max_pages", "per_query"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.acquire(**{key: 0})


if __name__ == "__main__":
    unittest.main()
