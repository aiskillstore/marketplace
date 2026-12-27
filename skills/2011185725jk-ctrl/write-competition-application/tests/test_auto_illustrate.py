"""Synthetic image placement tests. No project files or external services."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from docx import Document
from PIL import Image

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
from auto_illustrate import illustrate
from build_docx import build_document


def photo(uid, title, **values):
    return {"id": uid, "title": title, "description": "", "caption": title, "tags": [],
            "source": "Image credit", "role": "image", "usage": "background", "eligible": True,
            "width": 1600, "height": 900, "sha256": uid, "path": f"/images/{uid}.png", **values}


def section(heading, *texts):
    return [{"type": "heading1", "text": heading}, *({"type": "paragraph", "text": s} for s in texts)]


class Placement(unittest.TestCase):
    def test_retrieval_across_languages_at_right_paragraph(self):
        spec = {"title": "环境监测", "keywords": ["环境"],
                "blocks": section("城市热岛", "问题背景介绍。", "浅色屋顶有助于降低局部温度。")}
        images = [photo("a", "环境监测", quality=99),
                  photo("b", "Urban heat island and reflective roofs", tags=["浅色屋顶"])]
        original = deepcopy((spec, images))
        options = {"aliases": {"城市热岛": ["urban heat island"]}}
        out, log = illustrate(spec, images, options)
        self.assertEqual((spec, images), original)
        self.assertEqual((out, log), illustrate(spec, images[::-1], options))
        self.assertEqual([(r["id"], r["after_block"]) for r in log], [("b", 2)])
        self.assertIn("城市热岛", log[0]["matched"])
        self.assertIn("外部背景图", out["blocks"][3]["caption"])
        self.assertEqual(out["blocks"][3]["source"], "Image credit")

    def test_eligibility_and_off_topic_rejection(self):
        spec = {"project_keywords": ["orbit"], "blocks": section("Hydropower", "Project background and results")}
        rows = [photo("a", "Hydropower", eligible=1), photo("b", "Hydropower", eligible=False),
                photo("c", "Hydropower", source=""), photo("d", "Hydropower", role="winner"),
                photo("e", "Hydropower", path="https://example.org/p.png"),
                photo("f", "Project background results"), photo("g", "Satellite orbit"),
                photo("h", "Hydropower turbine", width=32, height=32)]
        self.assertEqual(illustrate(spec, rows), (spec, []))
        chinese = {"blocks": section("项目背景", "为社区提供公园绿地。")}
        self.assertEqual(illustrate(chinese, [photo("i", "项目背景与研究成果")]), (chinese, []))

    def test_proof_and_disabled_sections(self):
        blocks = section("Our prototype", "The telescope records star positions.")
        blocks += [{"type": "heading1", "text": "Results", "illustrate": False},
                   {"type": "heading2", "text": "Team"}, {"text": "The telescope"}]
        blocks += [{"type": "heading1", "text": "Telescope"}, {"text": "Telescope", "illustrate": False}]
        spec = {"blocks": blocks}
        images = [photo("a", "Telescope"), photo("b", "Telescope", usage="diagram")]
        self.assertEqual(illustrate(spec, images), (spec, []))
        images.append(photo("c", "Telescope", usage="project"))
        out, log = illustrate(spec, images)
        self.assertEqual([(r["id"], r["after_block"]) for r in log], [("c", 1)])
        self.assertEqual(out["blocks"][2]["caption"], "Telescope")

    def test_existing_figures_hash_dedup_and_idempotence(self):
        blocks = section("Climbing", "Climbing route")
        blocks += [{"type":"figure_pair", "items":[{"path":"/images/a.png"}, {"path":"/images/old.png"}]}]
        blocks += section("River", "Downstream river") + section("Delta", "Coastal delta")
        spec = {"blocks": blocks}
        images = [photo("a", "River"), photo("b", "River", sha256="duplicate"),
                  photo("c", "Coastal delta", sha256="duplicate")]
        out, log = illustrate(spec, images)
        self.assertEqual([r["id"] for r in log], ["c"])
        self.assertEqual(illustrate(out, images), (out, []))

    def test_exclusions_maximum_and_rendered_pixel_limit(self):
        blocks = section("Sorting", "Sorting conveyor") + section("Forests", "Pine forests")
        blocks[1]["keywords"] = ["conveyor"]
        images = [photo("a", "Sushi conveyor sorting belt", quality=100),
                  photo("b", "Sorting conveyor", width=3600, height=1800),
                  photo("c", "Forests", usage="diagram")]
        out, log = illustrate({"blocks": blocks, "max_image_px": 1000}, images,
                              {"min_ppi": 254, "max_figures": 1, "exclude": ["sushi"], "depth": False})
        self.assertEqual([r["id"] for r in log], ["b"])
        self.assertEqual((log[0]["width_cm"], log[0]["height_cm"]), (10, 5))
        self.assertGreaterEqual(log[0]["effective_ppi"], 254)
        self.assertFalse(out["blocks"][2]["depth"])

    def test_cli_to_real_word(self):
        with TemporaryDirectory() as temp:
            folder = Path(temp)
            picture = folder / "coral.png"
            Image.new("RGB", (600, 1200), "coral").save(picture)
            spec = {"blocks": section("Coral", "Underwater coral reef.")}
            images = [photo("a", "Reef profile", path=str(picture), usage="diagram", width=600, height=1200)]
            for name, data in [("spec", spec), ("images", {"images":images}), ("options", {"max_height_cm":8})]:
                (folder / f"{name}.json").write_text(json.dumps(data), encoding="utf-8")
            subprocess.run([sys.executable, str(SCRIPTS / "auto_illustrate.py"), "spec.json", "images.json",
                            "--options", "options.json", "--out", "out.json", "--log", "log.json"],
                           check=True, cwd=folder, capture_output=True, timeout=30)
            out = json.loads((folder / "out.json").read_text(encoding="utf-8"))
            docx = folder / "demo.docx"
            build_document(out, docx, folder)
            doc = Document(docx)
            self.assertEqual(len(doc.inline_shapes), 1)
            self.assertAlmostEqual(doc.inline_shapes[0].width.cm, 4, places=3)
            self.assertAlmostEqual(doc.inline_shapes[0].height.cm, 8, places=3)
            self.assertIn("Schematic", doc.paragraphs[-2].text)
            self.assertEqual(doc.paragraphs[-1].text, "Image credit")


if __name__ == "__main__":
    unittest.main()
