"""Synthetic cases for adaptive writing, provenance and rendering decisions."""
from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
import sys
import tempfile
import unittest

from docx import Document
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from entry_strategy import adapt, common_order, study_report, choose_route
from prepare_submission import run
from auto_illustrate import illustrate
from build_docx import build_document
from winner_profile import profile


def draft():
    return {"blocks": [{"type": "heading1", "text": "检测结果", "purpose": "results"},
                       {"type": "paragraph", "text": "零件计数"},
                       {"type": "heading1", "text": "设计方案", "purpose": "design"},
                       {"type": "paragraph", "text": "光学部件"}]}


class EntryStrategy(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        base = self.root / "files/winner"
        base.mkdir(parents=True)
        self.path = base / "x.docx"
        doc = Document()
        for label in ("问题分析", "设计方案", "测试结果", "局限性"):
            doc.add_heading(label, 1)
            for _ in range(3):
                doc.add_paragraph("与基线相比，采用不同的观察条件。数据显示，样本的差异较小。因此不能说明研究假设已经成立。")
        doc.add_paragraph("DO_NOT_TRANSFER_THIS_SENTENCE")
        doc.save(self.path)
        digest = sha256(self.path.read_bytes()).hexdigest()
        self.files = [{"role": "winner", "path": "files/winner/x.docx", "id": digest[:16],
                       "format": "docx", "sha256": digest, "year": "2024", "title": "国奖一等奖"}]
        self.sample = {"sha256": digest, "verified": True, "proof_url": "https://contest.example/list",
                       "checked_on": "2025-01-01", "level": "national", "year": "2024",
                       "award": "Sample winner", "family": "engineering", "event": "机器人竞赛", "locator": "No. 3"}
        self.job = {"event": "机器人竞赛", "learning": {"levels": ["national"],
                    "new_draft": True, "verified_samples": [self.sample]}}

    def test_local_source_drives_order_but_no_copy(self):
        original = draft()
        spec, settings, plan = adapt(self.job, original, self.files, self.root, "zh")
        self.assertEqual(len(plan["selected"]), 1)
        self.assertEqual(plan["basis"], "samples")
        self.assertEqual([b["purpose"] for b in spec["blocks"] if "purpose" in b], ["design", "results"])
        self.assertTrue(spec["blocks"][-1]["project_only"])
        self.assertEqual(original, draft())
        self.assertTrue(plan["transitions"])
        self.assertNotIn("DO_NOT_TRANSFER", json.dumps(plan) + str(spec) + study_report(plan))
        self.assertTrue(settings["depth"])

    def test_source_checks(self):
        for change, status in [({"level": "regional"}, "other_level"), ({"verified": False}, "unverified"),
                               ({"year": "2022"}, "unverified"), ({"family": "venture"}, "different_family"),
                               ({"proof_url": "file:///paper"}, "unverified"), ({"sha256": "bad"}, "unverified")]:
            job = deepcopy(self.job)
            job["learning"]["verified_samples"][0].update(change)
            _, _, plan = adapt(job, draft(), self.files, self.root, "zh")
            self.assertFalse(plan["selected"])
            self.assertEqual(plan["observations"][0]["status"], status)

    def test_visual_notes_must_be_bound_to_seen_figures(self):
        self.sample["visual_checks"] = [{"locator": "p.999", "type": "chart"}]
        with self.assertRaisesRegex(ValueError, "Visual observation"):
            adapt(self.job, draft(), self.files, self.root, "zh")

    def test_same_text_only_one_vote(self):
        copy = self.path.with_name("y.docx")
        doc = Document(self.path)
        doc.core_properties.title = "Another edition"
        doc.save(copy)
        digest = sha256(copy.read_bytes()).hexdigest()
        self.job["learning"]["verified_samples"].append(dict(self.sample, sha256=digest))
        self.files.append(dict(self.files[0], path="files/winner/y.docx", id=digest[:16], sha256=digest))
        _, _, plan = adapt(self.job, draft(), self.files, self.root, "zh")
        self.assertEqual(plan["sample_count"], 1)
        self.assertEqual(plan["observations"][1]["status"], "duplicate_text")

    def test_rules_override_previous_work(self):
        self.job["learning"]["rules"] = {"section_order": ["results", "design"], "body_pt": 12,
                                         "allow_images": False, "allow_depth": False}
        spec, opts, plan = adapt(self.job, draft(), self.files, self.root, "zh")
        self.assertEqual(plan["basis"], "official")
        self.assertEqual(spec["blocks"][0]["purpose"], "results")
        self.assertEqual(spec["blocks"][1]["size"], 12)
        self.assertEqual(opts["max_figures"], 0)
        self.assertFalse(opts["depth"])
        self.job["template_fill"] = {"mapping": "template.json"}
        locked, opts, plan = adapt(self.job, draft(), self.files, self.root, "zh")
        self.assertTrue(plan["locked"])
        self.assertEqual(locked, draft())

    def test_conflicting_precedence_and_anchor_guard(self):
        order, _, conflicts = common_order(["context", "problem", "results"],
            [{"functions": ["context", "problem", "results"]}, {"functions": ["problem", "context", "results"]}])
        self.assertEqual(order[:2], ["context", "problem"])
        self.assertIn(["context", "problem"], conflicts)
        original = draft()
        original["blocks"][1]["text"] = "见图 3"
        result, _, plan = adapt(self.job, original, self.files, self.root, "zh")
        self.assertEqual(plan["order_action"], "anchor_guard")
        self.assertEqual(result["blocks"][0]["text"], "检测结果")

    def test_case_notes_never_count_as_full_papers(self):
        job = {"event": "全国大学生数学建模竞赛", "learning": {"track": "本科组"}}
        _, _, plan = adapt(job, {"title": "定价与聚类的空间分布"}, [], self.root, "zh")
        self.assertEqual(plan["reading_notes"][0]["id"], "B248")
        self.assertFalse(plan["selected"])
        self.assertIn("正式名单", study_report(plan))
        job["learning"]["track"] = "专科组"
        self.assertFalse(adapt(job, draft(), [], self.root, "zh")[2]["reading_notes"])

    def test_image_choice_and_caption_position(self):
        path = self.root / "image.png"
        Image.new("RGB", (1200, 700), "navy").save(path)
        row = {"role": "image", "usage": "background", "eligible": True, "title": "零件计数",
               "path": str(path), "source": "demo", "id": "a", "width": 1200, "height": 700}
        spec, _, _ = adapt(self.job, draft(), self.files, self.root, "zh")
        self.assertFalse(illustrate(spec, [row])[1])
        row["title"] = "光学部件"
        photo = dict(row, usage="diagram", id="b")
        spec, logs = illustrate(spec, [row, photo], {"preferred_visuals": ["diagram"], "caption_position": "above"})
        self.assertEqual(logs[0]["id"], "b")
        build_document(spec, self.root / "final.docx", self.root)
        ps = Document(self.root / "final.docx").paragraphs
        before = next(i for i, p in enumerate(ps) if "示意图" in p.text)
        self.assertTrue(ps[before + 1]._p.xpath(".//w:drawing"))

    def test_event_and_criteria(self):
        for name, kind in [("数学建模竞赛", "modeling"), ("工业设计", "design"), ("商业计划", "venture"),
                           ("社区服务", "public"), ("辩论", "writing"), ("科学实验", "science")]:
            self.assertEqual(choose_route(name, draft(), {})[0], kind)
        self.assertEqual(choose_route("Open", draft(), {"criteria": ["传感器", "样机"]})[0], "engineering")

    def test_nested_proof_sections_keep_project_only(self):
        original = draft()
        original["blocks"].insert(1, {"type": "heading2", "text": "检测装置"})
        result, _, _ = adapt(self.job, original, [], self.root, "zh")
        section = next(b for b in result["blocks"] if b.get("text") == "零件计数")
        self.assertTrue(section["project_only"])

    def test_previous_version_opt_out_and_locked_no_draft(self):
        config = {"project": draft(), "learning": False}
        p = self.root / "job.json"
        p.write_text(json.dumps(config), encoding="utf-8")
        result = run(p, self.root / "prior", offline=True, render=False)
        self.assertNotIn("strategy", result)
        config["learning"] = {"rules": {"locked_layout": True}}
        p.write_text(json.dumps(config), encoding="utf-8")
        result = run(p, self.root / "fixed", offline=True, render=False)
        self.assertTrue(result["incomplete"])
        self.assertNotIn("draft.docx", result["outputs"])
        self.assertIn("strategy.md", result["outputs"])

    def test_profile_does_not_emit_sentences(self):
        data = profile(self.path)
        self.assertTrue(data["usable"])
        self.assertEqual(data["argument_signals"][0]["move"], "baseline")
        self.assertNotIn("DO_NOT_TRANSFER", str(data))


if __name__ == "__main__":
    unittest.main()
