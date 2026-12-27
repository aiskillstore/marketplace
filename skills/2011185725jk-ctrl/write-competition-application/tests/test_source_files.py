"""Offline discovery fixtures. No network requests or downloaded entries."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from source_files import discover, parse_page

ROOT = "https://event.example.org/"
HOSTS = {"event.example.org"}


class SourceFiles(unittest.TestCase):
    def test_awards_linked_by_rank_but_not_rosters(self):
        docs, _ = parse_page(b"""
            <h1>2025: Winning Solutions</h1>
            <a href="rank2.pdf">Challenge Runner Up</a>
            <a href="../rank1.PDF#page=1">Challenge Champion, Team Award</a>
            <a href="/rank1.PDF">First Prize</a>
            <a href="teams.pdf">Winning Teams List</a>
            <a href="winners.pdf">Winners</a>
            <a href="rules.pdf">Rules</a>
            <a href="rank3.pdf">Third Place</a>
        """, ROOT)
        self.assertEqual([item["url"] for item in docs],
                         [ROOT+"rank1.PDF", ROOT+"rank2.pdf", ROOT+"rank3.pdf"])
        self.assertTrue(all(item["role"] == "winner" and item["year"] == "2025" for item in docs))
        self.assertIn("Champion", docs[0]["context"])

    def test_prose_intro_and_award_year(self):
        docs, _ = parse_page(b"""
            <h1>2026 Student Paper Competition Winners</h1>
            <p>Her winning paper, <a href="river%20floods.pdf">River Floods in 2022</a>, examines flooding.</p>
            <p><b>Student</b> submitted a winning paper: <a href="two.pdf">Case study</a>.</p>
            <p><a href="map.pdf">Site map</a></p>
        """, ROOT)
        self.assertEqual([item["year"] for item in docs], ["2026","2026"])
        self.assertIn("winning paper", docs[0]["context"])
        self.assertEqual(docs[0]["url"], ROOT+"river%20floods.pdf")

    def test_form_and_word_template(self):
        docs, _ = parse_page(b"""
            <h1>Solution Templates</h1>
            <a href="template.zip">Template LaTeX</a>
            <a href="Word_Templates_2026.docx">Download the Word template</a>
            <a href="form.pdf">Art Competition Entry Form</a>
            <a href="template-help.docx">Template guidelines</a>
            <a href="other.docx">Privacy Policy</a>
        """, ROOT)
        self.assertEqual([d["role"] for d in docs], ["template","template"])
        self.assertEqual(docs[0]["year"], "2026")

    def test_chinese_legacy_html(self):
        data = """<meta charset="gbk"><h1>2025 校赛通知</h1>
            <a href="/download.jsp?file=62">项目申报书模板.docx</a>
            <a href="win.pdf">一等奖论文</a>
            <a href="names.pdf">获奖作品名单</a>
            <a href="other.pdf">获奖论文摘要</a>
        """.encode("gbk")
        docs, _ = parse_page(data, ROOT)
        self.assertEqual([d["role"] for d in docs], ["template","winner"])
        self.assertEqual(docs[0]["url"], ROOT+"download.jsp?file=62")

    def test_multilingual_and_ignored_unsafe_links(self):
        docs, more = parse_page("""
            <a href="/form.docx">Formulario de inscripción</a>
            <a href="/texte.pdf">Œuvre primée</a>
            <a href="/files.PDF">受賞作品</a>
            <a href="http://event.example.org/entry.pdf">Entry form</a>
            <a href="//cdn.example.org/entry.pdf">Entry form</a>
            <a href="/entry.pdf?token=hidden">Entry form</a>
            <a href="/entry.docm">Entry form</a>
            <div hidden><a href="unused.pdf">Entry form</a></div>
            <a href="javascript:alert(1)">Entry form</a>
            <a href="https://other.example.org/archive">Winning solutions</a>
        """.encode(), ROOT)
        self.assertEqual([d["role"] for d in docs], ["template","winner","winner"])
        self.assertFalse(more)

    @patch("source_files.fetch_bytes")
    def test_seed_order_and_allowlisted_redirect_context(self, fetch):
        fetch.side_effect = [
            (b'<a href="https://cdn.example.org/work.pdf">Winning paper</a>'
             b'<a href="archive">Archive</a>', ROOT+"final/"),
            (b'<a href="template.docx">Application template</a>', ROOT+"forms/"),
        ]
        docs, issues = discover([ROOT, ROOT+"forms/"], HOSTS | {"cdn.example.org"})
        self.assertEqual(fetch.call_count, 2)
        self.assertFalse(issues)
        self.assertEqual([d["page"] for d in docs], [ROOT+"final/", ROOT+"forms/"])
        self.assertEqual(docs[0]["url"], "https://cdn.example.org/work.pdf")

    @patch("source_files.fetch_bytes")
    def test_page_budget_and_error_isolation(self, fetch):
        fetch.side_effect = [
            OSError("unavailable"),
            (b'<a href="/news">News</a><a href="/archive">Archive</a>'
             b'<a href="win">Winning papers</a><a href="/other">Winning Teams List</a>', ROOT),
            (b'<a href="/a.pdf">Winning paper</a>', ROOT+"win"),
        ]
        docs, issues = discover(["https://unapproved.example.org/", ROOT+"closed", ROOT, ROOT+"#again"],
                                HOSTS, max_pages=3)
        self.assertEqual(len(issues), 2)
        self.assertTrue(all(issue["stage"] and issue["reason"] for issue in issues))
        self.assertEqual([c.args[0] for c in fetch.call_args_list], [ROOT+"closed", ROOT, ROOT+"win"])
        self.assertTrue(all(c.kwargs["max_bytes"] == 3_000_000 for c in fetch.call_args_list))
        self.assertEqual(docs[0]["page"], ROOT+"win")


if __name__ == "__main__":
    unittest.main()
