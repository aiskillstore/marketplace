from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import pilot as p


def fixture(key):
    d = dict(title="演示", topic=key, body="示例文本"+key, cover="无图", declaration="AI生成",
             evidence=[dict(claim="模拟", url="https://example.org", support="测试")])
    d["review"] = dict.fromkeys(p.CHECKS, True)
    d["review"]["version"] = p.inspect(d)["version"]
    return d


class TestPilot(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "test.db"

        p.journal(self.db, "init")

    def test_lost_db(self):
        wrong = self.db.with_name("missing.db")
        self.assertRaises(p.sqlite3.OperationalError, p.journal, wrong, "reserve", fixture("a"))
        self.assertFalse(wrong.exists())
        self.assertRaises(ValueError, p.journal, ":memory:", "init")
        self.assertRaises(FileExistsError, p.journal, self.db, "init")

    def test_version(self):
        d = fixture("a")
        self.assertEqual(p.inspect(d)["decision"], "READY")
        d["cover"] = "changed"
        self.assertIn("version", p.inspect(d)["missing"])

    def test_risk(self):
        d = fixture("保证赚钱")
        d["commercial"] = True
        d["review"]["version"] = p.inspect(d)["version"]
        r = p.inspect(d)
        self.assertTrue(r["scan"]["candidates"])
        self.assertEqual(r["decision"], "HOLD")

    def test_no_proof(self):
        d = fixture("a")
        d["evidence"] = []
        self.assertRaises(ValueError, p.journal, self.db, "reserve", d)

    def test_timeout_and_duplicate(self):
        r = p.journal(self.db, "reserve", fixture("a"), now=0)
        with self.assertRaisesRegex(ValueError, "unknown"):
            p.journal(self.db, "reserve", fixture("b"), now=90000)
        for state in ("pending", "live"):
            p.journal(self.db, "record", receipt=(r["id"], state, "demo"))
        with self.assertRaisesRegex(ValueError, "duplicate"):
            p.journal(self.db, "reserve", fixture("a"), now=90000)
        self.assertRaises(ValueError, p.journal, self.db, "record", receipt=(r["id"], "pending", "demo"))

    def test_limits(self):
        for i in range(2):
            r = p.journal(self.db, "reserve", fixture(str(i)), now=i*21600)
            p.journal(self.db, "record", receipt=(r["id"], "live", "demo"))
            if i == 0:
                with self.assertRaisesRegex(ValueError, "cooldown"):
                    p.journal(self.db, "reserve", fixture("b"), now=21599)
        with self.assertRaisesRegex(ValueError, "daily"):
            p.journal(self.db, "reserve", fixture("c"), now=43200)
        p.journal(self.db, "reserve", fixture("c"), now=57600)

    def test_report(self):
        self.assertIsNone(p.report([dict(hours=24, reads=1)])[24]["income"])

    def test_rank(self):
        self.assertEqual(len(p.rank([dict(topic="x", scores=[30,25,20,10,0])]*2)), 1)

