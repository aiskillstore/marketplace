import json
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class TraceOcclusionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        folder = Path(cls.temp.name)
        source = folder / 'main.swift'
        source.write_text('''import Foundation
import CoreGraphics
struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws { if !ok { throw ToolError(description: message) } }
struct Input: Decodable { let occlusions: [TraceOcclusion]?; let elapsed: Double; let until: Double? }
do {
    let input = try JSONDecoder().decode(Input.self, from: FileHandle.standardInput.readDataToEndOfFile())
    try validateTraceOcclusions(input.occlusions, [0, 1.0/30, 2.0/30], 40, 40, until: input.until, fps: 30)
    var pixels = [UInt8](repeating: 0, count: 80*80)
    pixels.withUnsafeMutableBytes { bytes in
        let context = CGContext(data: bytes.baseAddress, width: 80, height: 80, bitsPerComponent: 8,
            bytesPerRow: 80, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
        context.setFillColor(gray: 1, alpha: 1)
        context.fill(CGRect(x: 4, y: 36, width: 64, height: 8))
        clearTraceOcclusion(context, input.occlusions, input.elapsed, 2, 2)
    }
    print(String(data: try JSONSerialization.data(withJSONObject: [8, 24, 36, 48, 64].map { Int(pixels[40*80+$0]) }), encoding: .utf8)!)
} catch { fputs("Error: \\(error)\\n", stderr); exit(1) }
''')
        cls.binary = folder / 'trace-test'
        subprocess.run(['swiftc', str(ROOT / 'scripts/overlay_styles.swift'), str(source), '-o', str(cls.binary)],
                       check=True, capture_output=True)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def render(self, masks, elapsed=1/30, valid=True, until=None):
        result = subprocess.run([str(self.binary)], input=json.dumps(dict(occlusions=masks, elapsed=elapsed, until=until)),
                                text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, valid, result.stderr)
        return json.loads(result.stdout) if valid else result.stderr

    def test_mask_scales_and_clears_only_foreground_on_its_own_frame(self):
        masks = [dict(time=1/30, polygons=[[[10, 16], [20, 16], [20, 24], [10, 24]]])]
        self.assertEqual(self.render(masks), [255, 0, 0, 255, 255])
        self.assertEqual(self.render(masks, 2/30), [255]*5)
        self.assertEqual(self.render(None), [255]*5)

    def test_overlapping_masks_clear_the_union_without_holes(self):
        masks = [dict(time=1/30, polygons=[[[10, 16], [20, 16], [20, 24], [10, 24]],
                                         [[16, 16], [26, 16], [26, 24], [16, 24]]])]
        self.assertEqual(self.render(masks), [255, 0, 0, 0, 255])

    def test_retained_trail_uses_the_current_frame_mask_only(self):
        masks = [dict(time=.2, polygons=[[[10,16],[20,16],[20,24],[10,24]]])]
        self.assertEqual(self.render(masks, .2, until=.4), [255,0,0,255,255])
        self.assertEqual(self.render(masks, .1, until=.4), [255]*5)
        self.assertEqual(self.render(masks, 7/30, until=.4), [255]*5)

    def test_invalid_polygon_and_unmatched_or_duplicate_times_are_rejected(self):
        polygon = [[10, 16], [20, 16], [20, 24]]
        for masks in ([dict(time=-1, polygons=[polygon])], [dict(time=.01, polygons=[polygon])],
                      [dict(time=0, polygons=[polygon])]*2,
                      [dict(time=0, polygons=[polygon[:2]])],
                      [dict(time=0, polygons=[polygon + [[41, 20]]])]):
            with self.subTest(masks=masks):
                self.render(masks, valid=False)


if __name__ == '__main__':
    unittest.main()
