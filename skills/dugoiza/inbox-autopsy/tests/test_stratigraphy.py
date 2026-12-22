"""Exercise the v2 export against a real local mbox and SQLite database."""
import base64
from contextlib import closing
import mailbox
from unittest.mock import MagicMock, patch
import sqlite3
import tempfile
import unittest
from email.message import EmailMessage
from pathlib import Path
from scripts.detectives import run_all_detectives
from scripts.harvest import harvest_to_sqlite
from scripts.stratigraphy import RECORD, build_stratigraphy


class CalendarTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "sample.mbox"
        self.db = Path(self.tmp.name) / "sample.sqlite"

    def add(self, key, date="", parent=""):
        m = EmailMessage()
        m["From"] = "sender@example.org"
        m["To"] = "owner@example.org"
        m["Subject"] = "Correspondence about a visit"
        m["X-Gmail-Labels"] = "Starred, Inbox"
        m["Message-ID"] = "<" + key + "@example.org>"
        if date:
            m["Date"] = date
        if parent:
            m["In-Reply-To"] = "<" + parent + "@example.org>"
        m.set_content("Our visit was pleasant.")
        with closing(mailbox.mbox(self.path)) as box:
            box.add(m)

    def report(self, limit=0):
        harvest_to_sqlite(self.db, "mbox", self.path, ["owner@example.org"], limit)
        return run_all_detectives(self.db)["stratigraphy"]

    def test_index_offsets_edges_and_coverage(self):
        self.add("a", "Sat, 01 Jan 2022 00:15:00 +0300")
        self.add("b", "Mon, 03 Jan 2022 14:00:00 +0000", parent="a")
        self.add("unknown")
        self.add("unknown")
        st = self.report()
        rows = list(RECORD.iter_unpack(base64.b64decode(st["index"])))
        self.assertEqual(len(rows), len(st["letters"]))
        self.assertEqual([m["month"] for m in st["months"]], [12, 1])
        self.assertEqual([m["offset"] for m in st["months"]], [0, 1])
        self.assertEqual(st["edges"], [[0, 1, 1]])
        self.assertEqual(st["undated_offset"], 2)
        self.assertEqual(rows[1][2], 0)
        self.assertTrue(rows[1][4] & 32)
        self.assertEqual(rows[2][4] & 8, 0)
        for s in st["months"]:
            self.assertEqual(sum(s["primary_counts"]) + s["neutral_count"], s["total"])
            self.assertEqual(sum(d["total"] for d in s["days"]), s["total"])
        c = st["coverage"]
        self.assertEqual((c["discovered"], c["indexed_unique"], c["duplicates"], c["undated"]), (4,3,1,1))
        self.assertTrue(c["complete"])
        with closing(sqlite3.connect(self.db)) as conn:
            self.assertEqual(conn.execute("select count(*) from messages_fts").fetchone()[0], 3)
            keys = {r[0] for r in conn.execute("select msg_key from messages")}
        self.assertEqual({format(r[0], "016x") for r in rows}, keys)
        self.assertGreater(max(r[0] for r in rows), 2**53)
        limited = self.report(2)["coverage"]
        self.assertEqual((limited["indexed_unique"], limited["discovered"]), (2,4))
        self.assertTrue(limited["limited"])
        self.assertFalse(limited["complete"])

    def test_partial_imap_fetch_and_duplicate_folder(self):
        raw = b"From: agent@example.org\nDate: Wed, 01 Jan 2025 12:00:00 +0000\nMessage-ID: <same@example.org>\nSubject: Letter\n\nHello"
        client = MagicMock()
        client.select.side_effect = [("OK", []), ("OK", []), ("NO", []), ("NO", [])]
        client.search.side_effect = [("OK", [b"1 2 3"]), ("OK", [b"7"])]
        client.fetch.side_effect = [("OK", [(br"2 (FLAGS (\Flagged))", raw)]), ("OK", [(b"7", raw)])]
        with patch("scripts.harvest.imaplib.IMAP4_SSL", return_value=client), patch.dict(
            "os.environ", INBOX_AUTOPSY_IMAP_USER="test", INBOX_AUTOPSY_IMAP_APP_PASSWORD="test"
        ):
            cov = harvest_to_sqlite(self.db, "imap", max_messages=2)["coverage"]
        self.assertEqual((cov["discovered"], cov["failed"], cov["duplicates"], cov["indexed_unique"]), (4,1,1,1))
        self.assertTrue(cov["limited"])
        self.assertFalse(cov["complete"])
        self.assertTrue(all(call.kwargs.get("readonly") for call in client.select.call_args_list))
        self.assertTrue(all("BODY.PEEK[]" in call.args[1] for call in client.fetch.call_args_list))
        st = run_all_detectives(self.db)["stratigraphy"]
        self.assertTrue(base64.b64decode(st["index"])[14] & 32)

    def test_only_undated_and_multiple_semantics(self):
        self.add("missing")
        st = self.report()
        self.assertEqual(st["years"], [])
        self.assertEqual(st["total"], 1)
        with closing(sqlite3.connect(self.db)) as conn:
            from scripts.detectives import _load_all_messages
            msgs, meta = _load_all_messages(conn)
        key = msgs[0]["msg_key"]
        combined = build_stratigraphy(msgs, {key: {("detonators","a"), ("money","b")}}, meta)
        row, = RECORD.iter_unpack(base64.b64decode(combined["index"]))
        self.assertEqual((row[2], row[3]), (1, 3))

