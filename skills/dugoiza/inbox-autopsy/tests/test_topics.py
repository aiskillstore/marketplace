import base64
import struct
import unittest
from scripts.topics import apply_agent, term_links
from scripts.review_topics import review


class TopicTests(unittest.TestCase):
    def test_review_prioritizes_supported_cross_year_candidates(self):
        raw = b"".join(struct.pack("<QIBBBB", i, 0, 0, 0, 0, 0) for i in range(4))
        model = {
            "index": base64.b64encode(raw),
            "letters": [["", "Workshop", "Evidence", ""] for _ in range(4)],
            "months": [dict(year=year, month=1, offset=i, total=1)
                       for i, year in enumerate([2010, 2022, 2025, 2026])],
            "edges": [[0, 3, 0], [2, 3, 1]],
            "topics": [[1, 3, "Seminar notes", "terms"]],
        }
        methods = [p["method"] for p in review(model, limit=2)["pairs"]]
        self.assertCountEqual(methods, ["reply", "terms"])
        model["topics"].append([2, 3, "Workshop plans", "agent"])
        self.assertIn("Workshop plans", [p["untrusted_label"] for p in review(model)["pairs"]])

    def test_topic_matching_and_enrichment(self):
        letters = [["", title, "", ""] for title in (
            "Калибровка спектрометра", "Калибровки спектрометра", "Калибровка спектрометра",
            "Калибровка спектрометра", "Прогноз погоды", "")]
        raw = b"".join(struct.pack("<QIBBBB", i, 0, 0, 16 if i == 2 else 0, 2 if i == 3 else 0, 0)
                       for i in range(len(letters)))
        model = {"index": base64.b64encode(raw), "letters": letters}
        model["topics"] = term_links(model)
        self.assertEqual([(a,b,m) for a,b,_,m in model["topics"]], [(0,1,"terms")])
        apply_agent(model, [{"a": f"{i:016x}", "b": "0000000000000000", "topic": "Проверка прибора"}
                            for i in [1,1,2,3,5,99,0]])
        self.assertEqual(model["topics"], [[0,1,"Проверка прибора","agent"]])
