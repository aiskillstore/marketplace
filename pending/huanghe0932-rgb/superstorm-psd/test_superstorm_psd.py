import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import photoshopapi as ps
from PIL import Image
from psd_tools import PSDImage

from superstorm_psd import batch, build, inspect_psd


class ExportTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.scene = self.root / "template.json"
        self.out = self.root / "out.psd"
        self.png = self.out.with_suffix(".png")
        self.jobs = self.root / "jobs.json"
        self.spec = {
            "width": 320, "height": 150,
            "variables": {"label": "Letterpress", "pic": "red.png"},
            "layers": [
                {"name":"Base", "type":"solid", "color":"#123456"},
                {"name":"Photo", "type":"image", "x":12, "y":10, "width":41,
                 "height":41, "path":"${pic}", "fit":"cover"},
                {"name":"标题", "type":"text", "text":"${label}", "size":24,
                 "font":"ArialMT", "color":"#D17735", "x":27, "y":58}
            ]}
        for color in ("red", "blue"):
            Image.new("RGB", (28, 46), color).save(self.root / (color + ".png"))
        self.save()

    def save(self):
        self.scene.write_text(json.dumps(self.spec), encoding="utf-8")

    def test_text_descriptors_and_visible_channels(self):
        value = "June (4)\n初夏"
        info = build(self.scene, self.out, {"label":value})
        psd = PSDImage.open(self.out)
        self.assertEqual((info["width"], info["height"]), (320,150))
        self.assertEqual([r["name"] for r in info["layers"]], ["Base","Photo","标题"])
        self.assertEqual([l.kind for l in psd], ["pixel","pixel","type"])
        self.assertEqual(psd[1].bbox, (12,10,53,51))
        self.assertEqual(psd[2].text.replace("\r","\n"), value)
        self.assertIn("Editor", psd[2].engine_dict)
        self.assertTrue(psd[2].topil().getbbox())
        loaded = ps.LayeredFile_8bit.read(self.out)
        self.assertEqual(loaded.layers[0].text.replace("\r","\n"), value)
        with Image.open(self.png) as preview:
            self.assertEqual(psd.topil().tobytes(), preview.convert("RGB").tobytes())
            self.assertEqual(preview.getpixel((220,25)), (18,52,86,255))

    def test_layer_opacity(self):
        build(self.scene, self.out)
        for layer in PSDImage.open(self.out):
            self.assertEqual(layer.opacity, 255)
            self.assertEqual(layer.fill_opacity, 255)
            self.assertTrue(layer.visible)

    def test_batch_changes_images_and_text(self):
        self.jobs.write_text(json.dumps([
            {"name":"a"}, {"name":"b", "variables":{"label":"Ice", "pic":"blue.png"}}]))
        info = batch(self.scene, self.jobs, self.root)
        self.assertEqual(info["a"]["layers"][2]["text"], "Letterpress")
        self.assertEqual(inspect_psd(self.root/"b.psd")["layers"][2]["text"], "Ice")
        for stem, expected in (("a",(255,0,0)),("b",(0,0,255))):
            actual = PSDImage.open(self.root/(stem+".psd")).topil()
            self.assertEqual(actual.getpixel((39,30)), expected)

    def test_transparent_background(self):
        self.spec["layers"] = self.spec["layers"][1:]
        self.save()
        build(self.scene,self.out)
        self.assertEqual(PSDImage.open(self.out).topil().getpixel((0,0))[3],0)

    def test_protect_psd(self):
        self.out.write_bytes(b"protected")
        with self.assertRaises(FileExistsError):
            build(self.scene, self.out)
        self.assertEqual(self.out.read_bytes(), b"protected")
        self.assertFalse(self.png.exists())

    def test_protect_png(self):
        self.png.write_bytes(b"protected")
        with self.assertRaises(FileExistsError):
            build(self.scene, self.out)
        self.assertEqual(self.png.read_bytes(), b"protected")
        self.assertFalse(self.out.exists())

    def test_reject_paths(self):
        for bad in ("../red.png", str(self.root/"red.png"), "https://example.invalid/test.png"):
            with self.subTest(path=bad), self.assertRaises(ValueError):
                build(self.scene,self.out, {"pic":bad})
        self.assertFalse(self.out.exists())

    def test_reject_conflicting_or_escaping_jobs(self):
        for name in ("../outside", "A", "CON"):
            self.jobs.write_text(json.dumps([{"name":"a"},{"name":name}]))
            with self.assertRaises(ValueError):
                batch(self.scene,self.jobs,self.root)
        self.assertFalse((self.root/"a.psd").exists())

    def test_reject_duplicate_names(self):
        self.spec["layers"][1]["name"]="Base"
        self.save()
        with self.assertRaises(ValueError):
            build(self.scene,self.out)

    def test_reject_excessive_canvas(self):
        self.spec["width"]=95000
        self.save()
        with self.assertRaises(ValueError):
            build(self.scene,self.out)

    def test_unknown_variable(self):
        self.spec["layers"][2]["text"] = "${undeclared}"
        self.save()
        with self.assertRaises(ValueError):
            build(self.scene,self.out)

    def test_cli_json(self):
        cli = Path(__file__).with_name("superstorm_psd.py")
        result = subprocess.run([sys.executable,"-B",cli,"build",self.scene,self.out,
                                 "--set","label=Two rows"],capture_output=True,check=True)
        self.assertEqual(json.loads(result.stdout)["layers"][2]["text"], "Two rows")


if __name__ == "__main__":
    unittest.main()
