"""Synthetic ruled PDFs matching the public rosters' columns, without external downloads."""
from pathlib import Path
import sys
import unittest

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from cn_rosters import extract


def text(page, x, y, value):
    page.insert_text((x, y), value, fontname="china-s" if not value.isascii() else "helv", fontsize=9)


def center(page, y, value):
    text(page, (page.rect.width - len(value) * 9) / 2, y, value)


def ruled_page(doc, edges, rows, landscape=False, split=False):
    page = doc.new_page(width=842 if landscape else 595, height=595 if landscape else 842)
    for x in edges:
        page.draw_line((x, rows[0]), (x, rows[-1]))
    for y in rows:
        if split:
            page.draw_line((edges[0], y), (edges[1], y))
            page.draw_line((edges[1], y), (edges[-1], y))
        else:
            page.draw_line((edges[0], y), (edges[-1], y))
    return page


class Rosters(unittest.TestCase):
    def test_cc12_unruled_tables_and_page_spanning_title(self):
        layouts = [("top", "特等奖", 251), ("first", "一等奖", 245),
                   ("second", "二等奖", 315), ("third", "三等奖", 299)]
        for layout, award, edge in layouts:
            with self.subTest(layout=layout), pymupdf.open() as doc:
                page = doc.new_page()
                text(page, 100, 125, "第十二届挑战杯全国大学生课外学术科技作品竞赛")
                text(page, 160, 235, award + "项目获奖名单")
                text(page, 95, 442, "示范大学")
                text(page, edge, 442, "可再生能源")
                text(page, 294, 780, "1")
                page = doc.new_page()
                text(page, edge, 96, "应用研究")
                text(page, 94, 128, "某工程")
                text(page, edge, 128, "物流")
                text(page, 94, 160, "学院")
                text(page, edge, 160, "系统")
                data = doc.tobytes()
                self.assertEqual(extract(data, "cc12_" + layout), [
                    {"school": "示范大学", "title": "可再生能源应用研究", "locator": "p.1", "award": award},
                    {"school": "某工程学院", "title": "物流系统", "locator": "p.2", "award": award}])
                with self.assertRaises(ValueError):
                    extract(data, "cc12_first" if layout != "first" else "cc12_top")

    def test_cc12_skip_malformed_school_and_incomplete_final_item(self):
        with pymupdf.open() as doc:
            first = doc.new_page()
            text(first, 90, 125, "第十二届挑战杯全国大学生课外学术科技作品竞赛")
            text(first, 160, 235, "三等奖项目获奖名单")
            text(first, 95, 442, "错误字段")
            text(first, 308, 442, "不应输出")
            for _ in range(69):
                doc.new_page()
            last = doc.new_page()
            text(last, 95, 100, "测试大学")
            text(last, 299, 100, "材料测试")
            text(last, 95, 130, "测试学院")
            text(last, 299, 130, "材料在")
            self.assertEqual(extract(doc.tobytes(), "cc12_third"), [
                {"school": "测试大学", "title": "材料测试", "locator": "p.71", "award": "三等奖"}])

    def test_innovation_track_switch_and_private_columns(self):
        with pymupdf.open() as doc:
            edges = (41, 75.3, 251.9, 335.3, 440.3, 508, 665, 801)
            page = ruled_page(doc, edges, (140, 160, 205, 240, 260, 300), True)
            text(page, 100, 85, "中国国际大学生创新大赛（2025）高教主赛道获奖名单")
            center(page, 130, "冠军")
            text(page, 50, 153, "序号")
            text(page, 114, 153, "参赛项目")
            text(page, 355, 153, "学校")
            text(page, 45, 184, "D1")
            text(page, 85, 176, "智慧城市")
            text(page, 85, 193, "安全出行")
            text(page, 263, 184, "测试省")
            text(page, 347, 184, "测试大学")
            text(page, 449, 184, "负责人姓名")
            text(page, 524, 184, "队员姓名")
            text(page, 674, 184, "教师姓名")
            center(page, 227, "金奖")
            text(page, 48, 285, "1")
            text(page, 92, 285, "Solar")
            text(page, 345, 277, "Example")
            text(page, 345, 293, "University")
            result = extract(doc.tobytes(), "innovation25")
        self.assertEqual(result, [
            {"title": "智慧城市安全出行", "school": "测试大学", "award": "冠军",
             "locator": "p.1", "track": "高教主赛道"},
            {"title": "Solar", "school": "Example University", "award": "金奖",
             "locator": "p.1", "track": "高教主赛道"}])

    def test_red_track_uses_file_page_and_continues_award(self):
        with pymupdf.open() as doc:
            for i in (1, 2):
                page = ruled_page(doc, (41, 77.8, 266.5, 332, 425.8, 473, 660, 798), (140, 200), True)
                if i == 1:
                    text(page, 55, 85, "中国国际大学生创新大赛（2025）青年红色筑梦之旅赛道获奖名单")
                    center(page, 130, "银奖")
                text(page, 46, 180, str(i))
                text(page, 86, 180, "乡村推广")
                text(page, 343, 180, "农业大学")
                text(page, 428, 180, "不得采集")
                text(page, 400, 540, str(331 + i))
            result = extract(doc.tobytes(), "innovation25")
        self.assertEqual(result[-1], {"title": "乡村推广", "school": "农业大学", "award": "银奖",
                                      "locator": "p.2", "track": "青年红色筑梦之旅"})

    def test_cc14_split_borders_stop_before_invitational(self):
        with pymupdf.open() as doc:
            page = ruled_page(doc, (79.7, 385.3, 515.5), (110, 140, 170, 200, 230, 260), split=True)
            text(page, 110, 68, "第十四届挑战杯中国大学生创业计划竞赛全国决赛获奖名单")
            center(page, 130, "主体赛铜奖")
            center(page, 220, "一带一路国际邀请赛金奖")
            for y, name in [(160, "方案甲"), (190, "方案乙"), (250, "专项赛")]:
                text(page, 85, y, name)
                text(page, 392, y, "示范大学")
            records = extract(doc.tobytes(), "cc14")
        self.assertEqual([r["title"] for r in records], ["方案甲", "方案乙"])
        self.assertEqual(set(r["track"] for r in records), {"主体赛"})
        self.assertEqual(set(r["award"] for r in records), {"铜奖"})

    def test_cc18_requires_number_and_resets_hong_kong_macau_awards(self):
        with pymupdf.open() as doc:
            page = ruled_page(doc, (50, 96, 393, 542), (90, 120, 150, 180, 210, 240, 270, 300))
            text(page, 120, 68, "第十八届挑战杯全国大学生课外学术科技作品竞赛授奖名单")
            center(page, 110, "三等奖")
            text(page, 130, 140, "作品名称")
            text(page, 459, 140, "学校")
            center(page, 200, "（港澳地区）")
            center(page, 260, "特等奖")
            for y in (170, 230, 290):
                text(page, 65, y, "1")
                text(page, 130, y, "工具研发")
                text(page, 421, y, "理工大学")
            records = extract(doc.tobytes(), "cc18")
        self.assertEqual([r["award"] for r in records], ["三等奖", "特等奖"])
        self.assertEqual(records[1]["track"], "港澳地区")

    def test_cc17_limit_and_invalid_layout(self):
        with pymupdf.open() as doc:
            for i in range(27):
                page = ruled_page(doc, (55, 417, 538), (110, 140, 170))
                if not i:
                    text(page, 110, 68, "第十七届挑战杯全国大学生课外学术科技作品竞赛授奖名单")
                    center(page, 130, "一等奖")
                text(page, 85, 160, "工具设计")
                text(page, 425, 160, "工程大学")
            data = doc.tobytes()
        self.assertEqual(len(extract(data, "cc17")), 26)
        for layout in ("cc18", "innovation25", "other"):
            with self.assertRaises(ValueError):
                extract(data, layout)
        with self.assertRaises(ValueError):
            extract(b"unsupported", "cc14")


if __name__ == "__main__":
    unittest.main()
