"""Private local fixtures for end-to-end ingestion, refresh, scope and learning."""
from contextlib import closing
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from docx import Document

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import case_library as lib
from case_match import CHALLENGE, ENTERPRISE, INNOVATION, event_group
from prepare_submission import run
from entry_strategy import choose_route


class CaseLibrary(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.root = self.base / "case-library"
        doc = Document()
        for label in ("问题分析", "模型建立", "测试结果", "局限性"):
            doc.add_heading(label, 1)
            for _ in range(4):
                doc.add_paragraph("本段模拟一项实验，用于测试排版和文字去重。多组样本的测量结果分别记录，尽量减少偏差。")
        doc.add_paragraph("PRIVATE_SAMPLE_SENTENCE_DO_NOT_EXPORT")
        self.source = self.base / "paper.docx"
        doc.save(self.source)
        self.data = self.source.read_bytes()
        self.row = dict(key="local-2025", kind="fulltext", event=CHALLENGE, year="2025",
                        family="modeling", title="城市热岛的预测模型", country="CN", school="样例大学",
                        award="教学样本", locator="p.2", verified=True, level="national", checked_on="2025-01-02",
                        proof_url="https://example.org/awards", page="https://example.org/entry",
                        sha256=lib.digest(self.data), path=self.source.name, topics=["高温", "热岛"])
        self.spec = {"title": "热浪与城市热岛", "blocks": [{"type": "paragraph", "text": "预测模型"}]}
        self.job = dict(event="大挑", project=self.spec, learning={"levels": ["national"]},
                        max_winners=0, max_images=0, max_templates=0)

    def sync(self, *rows):
        return lib.sync(self.root, {"cases": list(rows) or [self.row]}, self.base, offline=True)

    def task(self, name, offline=True):
        path = self.base / "job.json"
        path.write_text(json.dumps(self.job), encoding="utf-8")
        return run(path, self.base / name, offline=offline, materials_only=True)

    def test_integration_default_local_and_alias(self):
        self.assertEqual(self.sync()["eligible"], 1)
        self.job["learning"]["same_event_only"] = True
        with patch.object(lib, "fetch_bytes", side_effect=AssertionError):
            result = self.task("out")
        self.assertEqual(len(result["strategy"]["selected"]), 1)
        self.assertEqual(result["case_matches"]["fulltext"], ["local-2025"])
        self.assertEqual(len(result["files"]), 1)
        for filename in ("case-matches.html", "case-matches.json", "strategy.md"):
            self.assertNotIn("PRIVATE_SAMPLE_SENTENCE", (self.base / "out" / filename).read_text(encoding="utf8"))
        self.assertEqual((self.base / "out" / result["files"][0]["path"]).read_bytes(), self.data)

    def test_ingest_run_idempotent_and_auto_ingest(self):
        self.job["documents"] = [dict(self.row, role="winner")]
        self.job["max_winners"] = 1
        self.job["case_library"] = {"auto_ingest": True}
        self.job["learning"]["verified_samples"] = [self.row]
        result = self.task("source")
        self.assertEqual(result["library_import"], {"added": 1})
        self.assertFalse(lib.ingest_run(self.root, self.base / "source", self.job)["changes"])
        self.assertEqual(len(lib.records(self.root)), 1)
        with self.assertRaises(ValueError):
            lib.ingest_run(self.root, self.base / "source", {})

    def test_promote_discovered_entry_once(self):
        self.sync(dict(self.row, key="discovery", kind="unknown", verified=False))
        state = self.sync()
        self.assertEqual((state["records"], state["eligible"]), (1, 1))
        later = self.sync(dict(self.row, key="other-page", kind="related", verified=False))
        self.assertEqual(later["changes"], {"duplicate": 1})

    def test_revision_history_and_binding(self):
        self.sync()
        self.assertEqual(self.sync()["changes"], {"unchanged": 1})
        self.assertEqual(self.sync(dict(self.row, key="second-url"))["changes"], {"duplicate": 1})
        self.assertEqual(self.sync(dict(self.row, topics=["热浪"]))["changes"], {"updated": 1})
        self.assertEqual(self.sync(dict(self.row, kind="showcase"))["changes"], {"kept_verified": 1})
        with closing(lib.connection(self.root)) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM history").fetchone()[0], 1)
        self.source.write_bytes(self.data + b"changed")
        self.assertTrue(self.sync()["errors"])
        self.assertTrue(lib.records(self.root)[0]["eligible"])
        (self.root / lib.records(self.root)[0]["path"]).write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "Changed"):
            self.task("altered")

    def test_ineligible_and_out_of_scope(self):
        r = dict(self.row, verified=False)
        self.assertFalse(self.sync(r)["eligible"])
        self.assertFalse(self.sync(dict(r, kind="related"))["eligible"])
        self.sync()
        for options in ({"countries": ["JP"]}, {"years": ["2021"]}):
            self.assertFalse(lib.match_library(self.root, self.job, self.spec, options)["hits"])
        self.assertFalse(lib.match_library(self.root, self.job, {"title": "液压阀门", "keywords": ["液压"]}, {})["hits"])
        other = dict(self.job, event="国创赛")
        self.assertFalse(lib.match_library(self.root, other, self.spec, {"event_only": True})["fulltext"])
        self.assertFalse(lib.match_library(self.root, dict(self.job, learning={"family": "writing"}), self.spec, {})["fulltext"])

    def test_report_and_roster_not_counted_as_fulltext(self):
        row = {k: v for k, v in self.row.items() if k not in {"path", "sha256"}}
        excerpt = "学校发布的模拟项目介绍，供阅读核对，不计为全文。" * 5
        report = dict(row, kind="showcase", report_sha256=lib.digest(excerpt.encode()))
        roster = dict(row, key="from-list", kind="award_list")
        with patch("case_reports.fetch_bytes", return_value=(f"<p>{excerpt}</p>".encode(), row["page"])):
            result = lib.sync(self.root, {"cases": [report, roster]}, self.base)
        self.assertEqual(result["report_excerpts"], 1)
        self.job["learning"]["require_verified"] = True
        out = self.task("review")
        self.assertTrue(out["incomplete"])
        self.assertFalse(out["strategy"]["selected"])
        self.assertEqual(out["case_matches"]["leads"], [row["key"]])
        lead = lib.read_json(self.base / "review/case-matches.json")["leads"][0]
        self.assertEqual((self.base / "review" / lead["path"]).read_text(encoding="utf8"), excerpt)
        self.assertIn("site:edu.cn", lead["public_queries"][1])
        with patch("case_reports.fetch_bytes", return_value=(b"<p>maintenance</p>", "")):
            state = lib.sync(self.root, {"cases": [report]}, self.base, refresh=True)
        self.assertTrue(state["report_gaps"])

    def test_refresh_and_network_isolation(self):
        row = dict(self.row, url="https://example.org/sample.docx")
        row.pop("path")
        (self.base / "sources.json").write_text(json.dumps({"cases": [row]}), encoding="utf8")
        self.job["case_library"] = {"source": "sources.json", "update_after_days": 7}
        with patch.object(lib, "fetch_bytes", return_value=(self.data, row["url"])) as network:
            self.task("first", False)
            self.task("second", False)
            self.job["case_library"]["update_after_days"] = 0
            self.task("offline")
            self.assertEqual(network.call_count, 1)
            self.task("third", False)
            self.assertEqual(network.call_count, 2)
            self.assertEqual(network.call_args.args[0], row["url"])

    def test_private_input_and_invalid_params(self):
        self.assertTrue(self.sync(dict(self.row, path="../untrusted.docx"))["errors"])
        self.assertTrue(self.sync(dict(self.row, proof_url="https://example.org/?token=test"))["errors"])
        self.assertTrue(self.sync(dict(self.row, path="//untrusted/x.docx"))["errors"])
        with self.assertRaises(ValueError):
            lib.match_library(self.root, self.job, self.spec, {"top_k": 99})
        self.job["case_library"] = False
        self.assertNotIn("case_matches", self.task("off"))
        self.job["case_library"], self.job["learning"] = {}, False
        self.assertNotIn("case_matches", self.task("off2"))

    def test_channels_and_missing_roster_binding(self):
        row = dict(self.row, url="https://example.org/original.pdf")
        row.pop("path")
        row.pop("sha256")
        row.pop("verified")
        with patch.object(lib, "discover", return_value=([dict(row, role="winner")], [])):
            found = list(lib.discover_rows({"organizers": [{"pages": [row["page"]]}]}, False, []))
        self.assertEqual(found[0]["kind"], "unknown")
        with self.assertRaises(ValueError):
            lib.index_roster(None, row, b"data", {"format": "pdf"}, "today")

    def test_empty_fields_do_not_outvote_real_signals(self):
        self.assertEqual(choose_route("", self.spec, {})[0], "modeling")
        self.assertEqual(event_group("挑战杯"), {CHALLENGE, ENTERPRISE})
        self.assertEqual(event_group("互联网＋"), {INNOVATION})
        self.assertEqual(event_group("挑战杯创业计划"), {ENTERPRISE})
        self.assertEqual(event_group("挑战杯课外学术"), {CHALLENGE})

    def test_display_terms_preserve_whole_phrases(self):
        row = {"title": "智能爬壁机器人", "matched": ["壁机", "爬壁", "器人", "机器"]}
        labels = lib.readable_terms(row, {"title": "巡检用爬壁机器人"}, {})
        self.assertEqual(labels, ["爬壁机器人"])

    def test_strict_award_evidence(self):
        self.sync(dict(self.row, proof_type="university"))
        self.job["learning"]["require_official"] = True
        self.assertFalse(lib.match_library(self.root, self.job, self.spec, {})["fulltext"])
        self.sync(dict(self.row, proof_type="organizer"))
        self.assertEqual(len(lib.match_library(self.root, self.job, self.spec, {})["fulltext"]), 1)

    def test_pinned_pack_and_levels(self):
        entries = lib.package("all")
        self.assertTrue(all(r["country"] == "CN" for r in lib.package("china")["cases"]))
        self.assertTrue(all(r["country"] != "CN" for r in lib.package("global")["cases"]))
        keys = set()
        for row in entries["cases"] + entries["rosters"]:
            self.assertNotIn(row["key"], keys)
            keys.add(row["key"])
            if row.get("kind") == "fulltext":
                self.assertTrue(lib.checked_record(row, row))
            if "url" in row:
                self.assertRegex(row["sha256"], "^[0-9a-f]{64}$")
                self.assertTrue(lib.safe_page(row["url"]))


if __name__ == "__main__":
    unittest.main()
