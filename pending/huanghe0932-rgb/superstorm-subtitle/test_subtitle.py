import subprocess
import sys
from pathlib import Path
import tempfile
import unittest

import superstorm_subtitle as s


ROOT = Path(__file__).resolve().parent
EX = ROOT / "examples"


class SubtitleTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)

    def source(self, content, name="test.lrc", codec="utf-8"):
        p = self.base / name
        p.write_bytes(content.encode(codec))
        return p

    def test_demo(self):
        res = s.convert([EX / "harbor.zh.lrc", EX / "harbor.en.srt"])
        self.assertEqual(s.render(res.cues), (EX / "harbor.dual.srt").read_text(encoding="utf-8"))
        self.assertEqual((res.duplicates, res.overlaps, len(res.warnings)), (1, 1, 0))
        self.assertEqual((res.cues[0].start, res.cues[0].end), (500, 4000))

    def test_encodings(self):
        for codec in ["utf-8", "utf-8-sig", "gb18030", "utf-16", "utf-16-le", "utf-16-be"]:
            with self.subTest(codec=codec):
                p = self.source("[00:00.001]中文测试", codec=codec)
                self.assertEqual(s.convert([p]).cues, (s.Cue(1, 3001, "中文测试"),))

    def test_offset_repeated_tag_and_pause(self):
        p = self.source("[00:04.01][00:00.1]Go\n[00:02]\n[offset:-100]")
        self.assertEqual(s.convert([p], shift_ms=50, tail_ms=800).cues,
                         (s.Cue(50, 1950, "Go"), s.Cue(3960, 4760, "Go")))

    def test_cut(self):
        p = self.source("[00:00]a\n[00:01]b\n[00:02]c\n[00:04]d")
        self.assertEqual(s.convert([p], shift_ms=-1500, duration_ms=950).cues,
                         (s.Cue(0, 500, "b"), s.Cue(500, 950, "c")))

    def test_corrupt_line(self):
        res = s.convert([self.source("[00:73]bad\n[00:00]ok")])
        self.assertIn("test.lrc:1", res.warnings[0])
        self.assertEqual(res.cues[0].text, "ok")

    def test_srt(self):
        p = self.source("1\n01:00:01.22 --> 01:00:03.001\nhello\n你好\n\n"
                        "2\n01:00:03,999 --> 01:00:02,000\nbad\n", "a.srt")
        res = s.convert([p])
        self.assertEqual(res.cues, (s.Cue(3601220, 3603001, "hello\n你好"),))
        self.assertIn("a.srt:7", res.warnings[0])

    def test_missing_separator(self):
        p = self.source("00:00:00,001 --> 00:00:02,002\na\n"
                        "2\n00:00:02,000 --> 00:00:02,900\nb", "en.srt")
        res = s.convert([p])
        self.assertEqual(res.cues, (s.Cue(1, 2000, "a"), s.Cue(2000, 2900, "b")))
        self.assertTrue(res.warnings)

    def test_literal_arrow(self):
        p = self.source("00:00:00,100 --> 00:00:01,500\nExit --> right", "sign.srt")
        self.assertEqual(s.convert([p]).cues[0].text, "Exit --> right")

    def test_identical_start(self):
        a = self.source("[00:02]α\n[00:04]β")
        b = self.source("[00:02]A\n[00:04.010]B", "other.lrc")
        result = s.convert([a, b])
        self.assertEqual([x.text for x in result.cues], ["α\nA", "β", "B"])

    def test_bad_options(self):
        p = self.source("[00:00]text")
        for kw in [dict(shift_ms=-4000), dict(duration_ms=0), dict(tail_ms=-5),
                   dict(shift_ms=1.2)]:
            with self.assertRaises(ValueError):
                s.convert([p], **kw)

    def test_empty_input(self):
        for paths in [[], [self.source("nonsense")], [self.source("test", "a.txt")]]:
            with self.assertRaises(ValueError):
                s.convert(paths)

    def test_no_overwrite(self):
        p = self.source("00:00:00,400 --> 00:00:00,800\nok", "a.srt")
        old = p.read_bytes()
        res = s.convert([p], shift_ms=500)
        with self.assertRaises(FileExistsError):
            s.save(res, p)
        self.assertEqual(old, p.read_bytes())
        output = self.base / "新文件.srt"
        s.save(res, output)
        self.assertIn(b"\r\n", output.read_bytes())
        with self.assertRaises(FileExistsError):
            s.save(res, output)
        self.assertEqual(s.convert([output]).cues, res.cues)

    def test_cli_strict(self):
        p = self.source("missing\n[00:02]abc")
        out = self.base / "output.srt"
        cmd = [sys.executable, "-B", ROOT / "superstorm_subtitle.py", p, "-o", out]
        failed = subprocess.run(cmd + ["--strict"], capture_output=True)
        self.assertEqual(failed.returncode, 2)
        self.assertIn(b"test.lrc:1", failed.stderr)
        self.assertFalse(out.exists())
        done = subprocess.run(cmd, capture_output=True)
        self.assertEqual(done.returncode, 0)
        self.assertEqual(s.convert([out]).cues[0].text, "abc")


if __name__ == "__main__":
    unittest.main()
