"""Synthetic entry fixtures. These tests do not require an external sample library."""
import io
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from docx import Document
from docx.shared import Mm, Pt
from PIL import Image
import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from winner_profile import MAX_PAGES, profile

ZH = "本研究按月比较了客流量和当地季节气温变化，逐一记录样本的来源、采样日期与缺失值处理方式。"
EN = "We compared commuter counts against a baseline across six districts."


def picture():
    stream = io.BytesIO()
    Image.new("RGB", (80, 60), color="blue").save(stream, format="PNG")
    return stream.getvalue()


class WinnerProfiles(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def test_docx_chinese_structure_caption_and_privacy(self):
        doc = Document()
        doc.styles["Normal"].font.size = Pt(11)
        doc.styles["Heading 1"].font.size = Pt(16)
        doc.sections[0].left_margin = Mm(22)
        doc.add_paragraph("测试姓名 李小明")
        doc.add_paragraph("第五章 结论……42")
        doc.add_heading("摘 要", level=1)
        doc.add_paragraph(ZH * 10)
        doc.add_heading("一、问题重述", level=1)
        doc.add_heading("第二章 系统设计", level=1)
        doc.add_picture(io.BytesIO(picture()))
        doc.add_paragraph("图 1-1 系统结构示意图")
        doc.add_heading("3.1 实验结果", level=1)
        doc.add_paragraph("表 2：各区测量结果")
        doc.add_table(rows=1, cols=2)
        doc.add_heading("4 模型验证", level=1)
        doc.add_heading("5 结论与展望", level=1)
        path = self.root / "private-name.docx"
        doc.save(path)
        p = profile(path)
        self.assertTrue(p["usable"], p["reasons"])
        self.assertEqual(p["language"], "zh")
        self.assertEqual(p["functions"], ["summary", "problem", "design", "results", "validation", "conclusion"])
        self.assertEqual(p["sections"][0]["locator"], "paragraph:3")
        self.assertEqual(p["layout"]["body_pt"], 11)
        self.assertEqual(p["layout"]["heading_pt"], 16)
        self.assertAlmostEqual(p["layout"]["margins_mm"]["left"], 22, places=1)
        self.assertIsNone(p["pages"])
        self.assertIsNone(p["layout"]["whitespace_ratio"])
        self.assertIsNone(p["visuals"]["figures_per_page"])
        self.assertEqual(p["visuals"]["images"], 1)
        self.assertEqual(p["visuals"]["tables"], 1)
        self.assertEqual(p["visuals"]["figure_position"], "below")
        self.assertEqual(p["visuals"]["table_position"], "above")
        self.assertEqual(p["visuals"]["types"], ["diagram"])
        self.assertEqual(p["visuals"]["examples"][0],
                         {"kind": "figure", "function": "design", "locator": "paragraph:8",
                          "type": "diagram", "position": "below"})
        report = json.dumps(p, ensure_ascii=False)
        for private in ["李小明", "private-name", ZH]:
            self.assertNotIn(private, report)

    def test_pdf_english_labels_and_inline_references(self):
        path = self.root / "anon.pdf"
        with pymupdf.open() as doc:
            page = doc.new_page(width=600, height=780)
            page.insert_text((50, 45), "Private Author Name", fontsize=11)
            page.insert_text((50, 70), "Abstract: A controlled comparison.", fontsize=11)
            page.insert_text((50, 95), "Introduction", fontsize=15)
            page.insert_text((50, 125), "1. Defining the problem:", fontsize=15)
            page.insert_text((50, 155), "II. Research methods", fontsize=15)
            page.insert_text((50, 180), (EN + "\n") * 9, fontsize=11)
            page.insert_text((50, 340), "Figure 2 shows the differences.", fontsize=11)
            page.insert_text((50, 360), "Table 1 lists the underlying records.", fontsize=11)
            page.insert_text((50, 390), "3.1 Results", fontsize=15)
            page.insert_image((55, 412, 295, 592), stream=picture())
            page.insert_text((55, 611), "Figure 1: Heat map of observations", fontsize=10)
            page = doc.new_page()
            for i, heading in enumerate(["Sensitivity analysis", "Discussion", "Limitations",
                                         "Conclusions", "References", "Code Appendix"]):
                page.insert_text((50, 60 + 40*i), heading, fontsize=15)
            doc.save(path)
        p = profile(path)
        self.assertTrue(p["usable"], p["reasons"])
        self.assertEqual(p["language"], "en")
        self.assertEqual(p["sampled_pages"], [1, 2])
        self.assertEqual(p["functions"], ["summary", "context", "problem", "method", "results",
                                          "validation", "discussion", "limits", "conclusion", "references", "appendix"])
        self.assertEqual(p["layout"]["body_pt"], 11)
        self.assertEqual(p["layout"]["heading_pt"], 15)
        self.assertTrue(0 < p["layout"]["whitespace_ratio"] < 1)
        self.assertGreater(p["visuals"]["image_area_ratio"], 0)
        self.assertEqual(p["visuals"]["figure_captions"], 1)
        self.assertEqual(p["visuals"]["table_captions"], 0)
        self.assertEqual(p["visuals"]["figures_per_page"], .5)
        self.assertEqual(p["visuals"]["examples"][0],
                         {"kind": "figure", "function": "results", "locator": "p.1",
                          "type": "map", "position": "below"})
        self.assertNotIn("Private Author Name", json.dumps(p))

    def test_japanese_numbering_and_bracketed_captions(self):
        doc = Document()
        doc.add_heading("1. 研究の背景・目的", level=1)
        doc.add_heading("1-1. はじめに", level=2)
        doc.add_paragraph("各地域の観光客数を集計し、地域間の変化について同じ条件のもとで検討した。" * 12)
        doc.add_heading("1-2. 目的", level=2)
        doc.add_heading("２．研究の方法と手順", level=1)
        doc.add_paragraph("図1に示すように、表の値を比較した。")
        doc.add_picture(io.BytesIO(picture()))
        doc.add_paragraph("[図１；散布図]")
        doc.add_heading("３. データ分析の結果", level=1)
        doc.add_paragraph("表3-1：回帰分析の結果")
        doc.add_table(rows=2, cols=2)
        doc.add_heading("４. 結果の解釈", level=1)
        doc.add_heading("５. 本研究のまとめと展望", level=1)
        doc.add_heading("参考文献", level=1)
        path = self.root / "ja.docx"
        doc.save(path)
        p = profile(path)
        self.assertTrue(p["usable"], p["reasons"])
        self.assertEqual(p["language"], "ja")
        self.assertEqual(p["functions"], ["context", "problem", "method", "results",
                                          "discussion", "conclusion", "references"])
        self.assertEqual(p["visuals"]["figure_captions"], 1)
        self.assertEqual(p["visuals"]["types"], ["plot"])
        self.assertEqual(p["visuals"]["figure_position"], "below")
        self.assertEqual(p["visuals"]["table_position"], "above")
        self.assertEqual(p["visuals"]["examples"][1]["function"], "results")

    def test_reject_scans_and_rosters(self):
        scan = self.root / "image.pdf"
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_image(page.rect, stream=picture(), keep_proportion=False)
            doc.save(scan)
        self.assertIn("likely_scanned", profile(scan)["reasons"])
        for title in ["优秀作品获奖名单（公示）", "2025 List of Winners", "受賞論文一覧"]:
            doc = Document()
            doc.add_heading(title, level=1)
            doc.add_paragraph(ZH * 12)
            path = self.root / "roster.docx"
            doc.save(path)
            p = profile(path)
            self.assertFalse(p["usable"])
            self.assertIn("roster", p["reasons"])

    def test_short_corrupt_and_unsupported(self):
        path = self.root / "short.docx"
        doc = Document()
        doc.add_paragraph("Executive Summary")
        doc.save(path)
        self.assertIn("too_little_text", profile(path)["reasons"])
        with patch("winner_profile.MAX_XML", 100):
            self.assertIn("xml_too_large", profile(path)["reasons"])
        for ext in ["docx", "pdf", "bin"]:
            file = self.root / ("name." + ext)
            file.write_bytes(b"not a sample")
            self.assertFalse(profile(file)["usable"])

    def test_digest_ignores_formatting_and_line_breaks(self):
        results = []
        for i, text in enumerate([EN * 10, (EN.upper() + "\n") * 10, EN * 10 + "X"]):
            doc = Document()
            doc.add_paragraph(text).runs[0].font.size = Pt(10 + i)
            path = self.root / f"sample{i}.docx"
            doc.save(path)
            results.append(profile(path)["text_sha256"])
        self.assertEqual(len(results[0]), 64)
        self.assertEqual(results[0], results[1])
        self.assertNotEqual(results[0], results[2])

    def test_long_pdf_keeps_start_and_end(self):
        path = self.root / "long.pdf"
        with pymupdf.open() as doc:
            for _ in range(MAX_PAGES + 13):
                doc.new_page()
            doc[0].insert_text((50, 60), "Introduction")
            doc[-1].insert_text((50, 60), "References")
            doc.save(path)
        p = profile(path)
        self.assertEqual(p["pages"], MAX_PAGES + 13)
        self.assertEqual(len(set(p["sampled_pages"])), MAX_PAGES)
        self.assertEqual(p["sampled_pages"][-1], p["pages"])
        self.assertEqual(p["functions"], ["context", "references"])
        self.assertIn("sampled_pages_only", p["warnings"])


if __name__ == "__main__":
    unittest.main()
