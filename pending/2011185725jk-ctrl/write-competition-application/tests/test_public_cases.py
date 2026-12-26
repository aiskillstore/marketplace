"""Public adapters, range selection and separate presentation studies use only synthetic data."""
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import json

import pymupdf
from docx import Document

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import case_library as lib
from case_match import CHALLENGE, event_group, rank
from case_public_sources import attachments, github_files
from entry_strategy import CFA_EVENT, choose_route, compare
from prepare_submission import run


def response(value):
    return json.dumps(value).encode(), ""


class PublicSources(unittest.TestCase):
    def setUp(self):
        self.group = dict(event=CHALLENGE, family="engineering", repo="example/project", verified=True)
        self.article = dict(self.group, provider="wechat", page="https://mp.weixin.qq.com/s/example")

    @patch("case_public_sources.fetch_bytes")
    def test_only_public_documents_immutable_path(self, get):
        commit = "a"*40
        items = [{"type": "blob", "mode": mode, "size": 300, "path": name} for mode, name in [
            ("100644","docs/项目计划书.pdf"), ("100644","模板/计划书.docx"),
            ("120000","link/答辩PPT.pptx"), ("100644","代码.py"), ("100644","../项目书.pdf")]]
        get.side_effect = [response({"sha":commit}), response({"tree":items})]
        records = list(github_files(self.group))
        self.assertEqual(len(records), 1)
        self.assertIn("/"+commit+"/",records[0]["url"])
        self.assertEqual(records[0]["kind"], "unknown")
        self.assertNotIn("verified", records[0])
        with self.assertRaises(ValueError):
            list(github_files(dict(self.group, repo="//example.org/z")))

    @patch("case_public_sources.fetch_bytes")
    def test_articles_no_auth_no_guessing(self, get):
        article = """<a href="/sidebar.pdf">计划书.pdf</a>
        <div id="js_content"><a href="https://outside.example.org/a.pdf">项目书.pdf</a>
        <a href="/unsafe.pdf?token=test">获奖论文.pdf</a><a href="/1.pdf">计划书模板.pdf</a>
        <a href="javascript:void(0)" data-link="/p.pdf">获奖项目书.pdf</a></div>"""
        get.return_value = article.encode(), self.article["page"]
        rows = list(attachments(self.article))
        self.assertEqual([r["url"] for r in rows], ["https://mp.weixin.qq.com/p.pdf"])
        get.return_value = b"<p>login</p>", self.article["page"]
        with self.assertRaisesRegex(ValueError, "unavailable"):
            list(attachments(self.article))

    @patch("case_public_sources.fetch_bytes", side_effect=AssertionError)
    def test_offline_no_discovery(self, get):
        self.assertEqual(list(lib.discover_rows({"articles":[self.article], "repositories":[self.group]},True,[])),[])
        get.assert_not_called()

    @patch("case_public_sources.fetch_bytes")
    def test_bounded_university_and_team(self, get):
        for kind in ("university", "team"):
            url = "https://example.org/news/"
            get.return_value = '<a href="/download?id=8">决赛答辩.pptx</a>'.encode(),url
            row, = attachments(dict(self.article, provider=kind, page=url))
            self.assertEqual(row["url"],"https://example.org/download?id=8")
            self.assertEqual(row["kind"],"unknown")

    @patch("case_public_sources.fetch_bytes")
    def test_explicit_include_overrides_generic_matches_on_all_channels(self, get):
        article = """<div id="js_content">
        <a href="/slides.pdf">答辩PPT.pdf</a><a href="/other.pdf">调研报告.pdf</a>
        <a href="/template.pdf">答辩PPT模板.pdf</a></div>"""
        for provider in ("university", "team", "wechat"):
            group = dict(self.article, provider=provider, include=[" 答辩ppt ", " "])
            get.return_value = article.encode(), group["page"]
            row, = attachments(group)
            self.assertEqual(row["title"], "答辩PPT.pdf")
        files = [dict(path=name, type="blob", mode="100644", size=100)
                 for name in ("答辩PPT.pdf", "调研报告.pdf", "答辩PPT模板.pdf")]
        get.return_value = response({"tree": files})
        hit, = github_files(dict(self.group, commit="a"*40, include=group["include"]))
        self.assertEqual(hit["title"], "答辩PPT.pdf")


class Studies(unittest.TestCase):
    def setUp(self):
        area=tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.base=Path(area.name)
        self.root=self.base/"case-library"
        self.row=dict(key="sample-deck", event=CHALLENGE, family="engineering", country="CN",
                      title="工业质检与缺陷检测", year="2025", level="national", award="测试样本",
                      school="示例大学", page="https://example.org/file", checked_on="2026-01-01",
                      proof_url="https://example.org/prize", locator="p.1", verified=True, kind="deck")
        self.job=dict(event="挑战杯", project={"title":"PCB 工业质检"}, max_winners=0,
                      max_templates=0, max_images=0, learning={"family":"engineering"})
        with pymupdf.open() as doc:
            for s in ["PRIVATE_FORM", "Problem", "Results", "PRIVATE_APPENDIX"]:
                page=doc.new_page()
                page.insert_text((30,100),s+" "+" evidence for a prototype "*5)
            self.pdf=doc.tobytes()

    def add(self, data, **kw):
        row={**self.row, "sha256":hashlib.sha256(data).hexdigest(), "url":"https://example.org/document", **kw}
        with patch.object(lib, "fetch_bytes",return_value=(data,row["url"])):
            return lib.sync(self.root, {"cases":[row]}, self.base)

    def test_guide_integration_does_not_vote(self):
        result=self.add(self.pdf)
        self.assertFalse(result["eligible"])
        self.assertEqual(result["study_ready"],{"deck":1})
        j=self.base/"job.json"
        j.write_text(json.dumps(self.job),encoding="utf8")
        out=self.base/"out"
        report=run(j,out,offline=True,materials_only=True)
        self.assertFalse(report.get("incomplete"))
        self.assertFalse(report["strategy"]["selected"])
        self.assertEqual(report["case_matches"]["supplements"],["sample-deck"])
        hit,=lib.read_json(out/"case-matches.json")["supplements"]
        self.assertTrue((out/hit["notes"]).is_file())
        self.assertNotIn("PRIVATE_FORM",(out/hit["notes"]).read_text(encoding="utf8"))

    def test_unverified_is_pending(self):
        self.assertFalse(self.add(self.pdf,verified=False)["study_ready"])
        self.assertEqual(lib.records(self.root)[0]["kind"],"unknown")

    def test_duplicate_never_replaces_a_verified_guide(self):
        self.add(self.pdf)
        original, = lib.records(self.root)
        self.assertNotIn("_study", original)
        self.assertEqual(original["notes"], "study/" + lib.digest(self.pdf) + ".html")
        guide = self.root / original["notes"]
        before = guide.read_bytes()
        state = self.add(self.pdf, key="duplicate", award="CONFLICT", school="WRONG SCHOOL")
        self.assertEqual(state["changes"], {"duplicate": 1})
        self.assertEqual(guide.read_bytes(), before)
        self.assertEqual(lib.records(self.root), [original])
        self.assertEqual(self.add(self.pdf, summary="Updated")["changes"], {"updated": 1})
        self.assertIn("Updated", guide.read_text(encoding="utf8"))

    @patch.object(lib, "fetch_bytes", side_effect=AssertionError)
    def test_reviewed_ranges_required_before_downloading(self, get):
        for kind in ("excerpt", "speech"):
            for extra in ({}, {"span": []}, {"span": None}, {"span": [True, 2]},
                          {"span": [1, 2], "verified": False}, {"span": [2, 1]}):
                row = dict(self.row, kind=kind, sha256=lib.digest(self.pdf), url="https://example.org/doc")
                row.update(extra)
                state = lib.sync(self.root, {"cases": [row]}, self.base)
                self.assertTrue(state["errors"])
                self.assertEqual(state["records"], 0)
        get.assert_not_called()
        self.assertFalse((self.root / "originals").exists())

    def test_cfa_auto_route_and_alias_do_not_override_explicit_family(self):
        row = dict(lib.metadata(dict(self.row, event=CFA_EVENT, title="Example Commerce",
                                     family="venture")), verified=True, study_ready=True)
        for name in (CFA_EVENT, "CFA Research Challenge", "2026 CFA Institute Research Challenge"):
            family, hits = rank([row], {"event": name}, {"title": row["title"]}, {"event_only": True})
            self.assertEqual(family, "venture")
            self.assertTrue(hits[0]["selected_for_study"])
            self.assertEqual(choose_route(name, {}, {"family": "science"})[0], "science")
        self.assertEqual(event_group("揭榜挂帅"), {CHALLENGE})
        self.assertEqual(choose_route("Research competition", {}, {})[0], "science")

    def test_pdf_needs_explicit_fulltext_in_checks_ingest_and_matching(self):
        folder = self.base / "files" / "winner"
        folder.mkdir(parents=True)
        path = folder / "sample.pdf"
        with pymupdf.open() as doc:
            for _ in range(3):
                page = doc.new_page()
                page.insert_textbox((36, 36, 550, 750),
                                    "The prototype was compared with a baseline under controlled conditions. " * 12)
            path.write_bytes(doc.tobytes())
        check = dict(self.row, sha256=lib.digest(path.read_bytes()))
        check.pop("kind")
        item = dict(id="doc", path="files/winner/sample.pdf", format="pdf", role="winner",
                    title=check["title"], sha256=check["sha256"], year=check["year"])

        def compare_one(record):
            return compare([item], self.base, {"verified_samples": [record]}, "engineering", CHALLENGE, "", "en")

        with patch("entry_strategy.profile", side_effect=AssertionError):
            for record, expected in [(check, "kind_required"), (dict(check, kind="deck"), "separate_study"),
                                     (dict(check, kind="excerpt"), "separate_study")]:
                observations, selected = compare_one(record)
                self.assertFalse(selected)
                self.assertEqual(observations[0]["status"], expected)

        self.job["learning"]["verified_samples"] = [check]
        state = lib.ingest_run(self.root, self.base, self.job, {"files": [item]})
        self.assertFalse(state["eligible"])
        self.assertEqual(lib.records(self.root)[0]["kind"], "unknown")
        check["kind"] = "fulltext"
        self.assertEqual(len(compare_one(check)[1]), 1)
        self.assertEqual(lib.ingest_run(self.root, self.base, self.job, {"files": [item]})["eligible"], 1)
        self.job["learning"].pop("verified_samples")
        output = self.base / "matched"
        output.mkdir()
        report = {"files": [], "outputs": [], "language": "zh"}
        lib.attach_library(self.root, self.job, self.job["project"], {}, output, report)
        self.assertEqual(self.job["learning"]["verified_samples"][0]["kind"], "fulltext")

    def test_legacy_docx_check_still_works(self):
        folder = self.base / "files" / "winner"
        folder.mkdir(parents=True)
        path = folder / "sample.docx"
        doc = Document()
        for _ in range(12):
            doc.add_paragraph("The prototype was compared with a baseline under controlled conditions.")
        doc.save(path)
        check = dict(self.row, sha256=lib.digest(path.read_bytes()))
        check.pop("kind")
        item = dict(id="doc", path="files/winner/sample.docx", format="docx", role="winner",
                    title=check["title"], sha256=check["sha256"], year=check["year"])
        config = {"verified_samples": [check]}
        self.assertEqual(len(compare([item], self.base, config, "engineering", CHALLENGE, "", "en")[1]), 1)
        state = lib.ingest_run(self.root, self.base, {"learning": config}, {"files": [item]})
        self.assertEqual(state["eligible"], 1)

    def test_excerpt_removes_excluded_pages_on_and_offline(self):
        state=self.add(self.pdf,kind="excerpt",span=[2,3])
        self.assertFalse(state["errors"])
        row,=lib.records(self.root)
        with pymupdf.open(self.root/row["path"]) as doc:
            self.assertEqual(len(doc),2)
            self.assertNotIn("PRIVATE", "".join(p.get_text() for p in doc))
        self.assertEqual(len(list((self.root/"originals").iterdir())),1)
        self.assertNotEqual(row["source_sha256"],row["sha256"])
        source=dict(self.row,kind="excerpt",span=[2,3],url="https://example.org/document",sha256=lib.digest(self.pdf))
        old=lib.sync(self.root,{"cases":[source]},self.base,offline=True)
        self.assertFalse(old["errors"])
        self.assertEqual(old["changes"],{"unchanged":1})
        self.assertTrue(self.add(self.pdf,kind="excerpt",span=[2,7])["errors"])

    def test_speech_excludes_contacts_and_links_stay_inert(self):
        raw=("PRIVATE\n" + ("介绍样机的结构设计和对照实验。"*8+"\n")*3 + "CONTACT").encode()
        state=self.add(raw,kind="speech",span=[2,4])
        self.assertEqual(state["study_ready"],{"speech":1})
        row,=lib.records(self.root)
        saved=(self.root/row["path"]).read_bytes()
        self.assertNotIn(b"PRIVATE",saved)
        self.assertNotIn(b"CONTACT",saved)
        self.assertFalse(row["eligible"])
        self.assertTrue(self.add(raw,kind="speech",span=[1,6])["errors"])


if __name__=="__main__":
    unittest.main()
