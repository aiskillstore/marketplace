"""Regression checks for local technical views without Office or GPU dependencies."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from depth_render import EYE, View, render_depth


class DepthRender(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.dest = Path(temp.name) / "diagram.png"

    def test_near_surface_hides_far_surface_independent_of_order(self):
        def view(reverse):
            camera = View(EYE, 2, 120, 120)
            positions = [(1, -8*EYE), (2, 8*EYE)]
            for index, center in positions[:: -1 if reverse else 1]:
                camera.draw(index, center, (4,4,4), None, .5)
            return camera

        a, b = view(False), view(True)
        self.assertEqual(a.index[60,60], 2)
        np.testing.assert_array_equal(a.index, b.index)
        np.testing.assert_allclose(np.linalg.norm(a.normal[a.index>0], axis=1), 1, rtol=1e-5)

    def test_sample_includes_each_component_and_label(self):
        sample = json.loads((ROOT / "examples/depth-demo.json").read_text(encoding="utf-8"))
        spec = next(b["spec"] for b in sample["blocks"] if b["type"]=="diagram")
        render_depth(spec, {}, self.dest)
        with Image.open(self.dest) as image:
            self.assertGreaterEqual(image.width, 2000)
            self.assertAlmostEqual(image.info["dpi"][0], 300, delta=1)
            pixels = np.asarray(image)
            for layer in np.array_split(pixels, 3, axis=0):
                self.assertGreater((layer[:,:1200,0] < 160).sum(), 30_000)
                self.assertGreater((layer[:,1370:,0] < 160).sum(), 1_000)

    def test_top_conveyor_and_generic_layers_do_not_clip(self):
        layers = [{"name":name, "motif":name} for name in ("conveyor", "assembly", "plain")]
        render_depth({"layers":layers}, {"secondary":"#123F61"}, self.dest)
        with Image.open(self.dest) as image:
            pixels = np.asarray(image)
            self.assertTrue(np.all(pixels[:12]>249))
            self.assertTrue(np.all(pixels[:,-12:]>249))

    def test_do_not_truncate_or_substitute_unavailable_motifs(self):
        layer = {"name":"Layer"}
        for layers in ([layer], [layer, {"name":"Unknown","motif":"invented"}],
                       [layer, {"name":"Long","desc":"Length "*100}]):
            with self.assertRaises(ValueError):
                render_depth({"layers":layers}, {}, self.dest)
        self.assertFalse(self.dest.exists())
