import base64
from contextlib import closing, redirect_stderr, redirect_stdout
from email.message import EmailMessage
import io
import json
import mailbox
from pathlib import Path
import re
import tempfile
import unittest

from scripts import autopsy, render_dossier


def embedded(path):
    match = re.search(r'<script id="autopsy-payload" type="application/json">(.*?)</script>',
                      path.read_text(encoding="utf-8"), re.S)
    return json.loads(match[1])


class PersonalizationTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.work = Path(folder.name)
        self.html = self.work / "view.html"
        self.findings = self.work / "findings.json"
        self.review = self.work / "reviewed.json"
        self.settings = self.work / "export.json"
        self.mbox = self.work / "source.mbox"
        with closing(mailbox.mbox(self.mbox)) as box:
            for i in range(2):
                msg = EmailMessage()
                msg["From"] = "Editor <editor@example.org>"
                msg["To"] = "owner@example.org"
                msg["Subject"] = f"Exhibition {i}"
                msg["Message-ID"] = f"<exhibit{i}@example.org>"
                msg["Date"] = f"Mon, 01 Jun 202{i} 12:00:00 +0000"
                msg.set_content("Exhibit catalogue. " + "New text. " * 38 + f"Original text {i}.")
                box.add(msg)
        with redirect_stdout(io.StringIO()):
            autopsy.main(["--path", str(self.mbox), "--workdir", str(self.work)])
        self.report = json.loads(self.findings.read_text(encoding="utf-8"))
        raw = base64.b64decode(self.report["stratigraphy"]["index"])
        self.a, self.b = [raw[p:p+8][::-1].hex() for p in range(0, len(raw), 16)]
        self.profile = {"language": "en-GB", "material": "slate", "request": "Review exhibits",
                        "labels": {"Скрыть": "Hide"}, "groups": [{
                            "id": "art", "name": "Art", "mineral": "amber", "terms": ["Exhibit"],
                            "color": "#ffaabb", "from": "2020-01-01", "keys": [self.b]}]}
        self.entry = {"title": "A catalogue", "summary": "The editor sent an update.",
                      "quote": "Original text 0.", "groups": ["art"], "links": [
                          {"key": self.b, "reason": "The same catalogue", "quote": "Original text 1."}]}

    def render(self, value=None, settings=None):
        args = ["--input", str(self.findings), "--out", str(self.html)]
        if value is not None:
            self.review.write_text(json.dumps(value), encoding="utf-8")
            args += ["--enrich", str(self.review)]
        if settings is not None:
            self.settings.write_text(json.dumps(settings), encoding="utf-8")
            args += ["--profile", str(self.settings)]
        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            render_dossier.main(args)
        return embedded(self.html)

    def test_evidence_from_full_index_and_settings_round_trip(self):
        payload = self.render({"reviews": {self.a: self.entry}, "focus": self.a},
                              {"profile": self.profile})
        self.assertEqual(payload["focus"], self.a)
        self.assertEqual(payload["reviews"][self.a]["links"], self.entry["links"])
        self.assertEqual(payload["profile"]["groups"][0]["keys"], [self.b])
        self.assertEqual(payload["stratigraphy"]["letters"], self.report["stratigraphy"]["letters"])
        self.assertIn([0, 1, "The same catalogue", "agent"], payload["stratigraphy"]["topics"])
        self.assertEqual(self.render(), payload)
        new = self.render(settings=dict(self.profile, material="quartz"))
        self.assertEqual(new["profile"]["material"], "quartz")
        self.assertEqual(new["reviews"], payload["reviews"])

    def test_invalid_reviews_and_unknown_ids_do_not_replace_saved_data(self):
        before = self.render({"profile": self.profile, "reviews": {self.a: self.entry}})
        for bad in [dict(self.entry, quote="Invented"), dict(self.entry, groups=["missing"]),
                    dict(self.entry, links=[dict(self.entry["links"][0], key=self.a, quote=self.entry["quote"])]),
                    dict(self.entry, links=[dict(self.entry["links"][0], key="0"*16)]),
                    dict(self.entry, links=[dict(self.entry["links"][0], quote="Original text 0.")])]:
            with self.subTest(bad=bad), self.assertRaises((ValueError, SystemExit)):
                self.render({"reviews": {self.a: bad}})
        self.assertEqual(self.render(), before)

    def test_quarantine_anonymous_and_foreign_archive(self):
        self.render({"profile": self.profile, "reviews": {self.a: self.entry}})
        self.report["anonymous"] = True
        self.findings.write_text(json.dumps(self.report), encoding="utf-8")
        anon = self.render()
        self.assertTrue(anon["anonymous"])
        for key in ("profile", "reviews", "focus", "database"):
            self.assertNotIn(key, anon)
        for term in (self.a, self.b, "Original text", "editor@example.org", "Exhibition", "The same catalogue"):
            self.assertNotIn(term, json.dumps(anon))
        self.assertNotIn("letters", anon["stratigraphy"])
        self.assertNotIn("topics", anon["stratigraphy"])
        self.report.pop("anonymous")
        model = self.report["stratigraphy"]
        raw = bytearray(base64.b64decode(model["index"]))
        raw[14] |= 2
        model["index"] = base64.b64encode(raw).decode()
        self.findings.write_text(json.dumps(self.report), encoding="utf-8")
        with self.assertRaises((ValueError, SystemExit)):
            self.render({"reviews": {self.a: self.entry}, "profile": self.profile})
        raw[0] ^= 1
        model["index"] = base64.b64encode(raw).decode()
        self.findings.write_text(json.dumps(self.report), encoding="utf-8")
        self.assertFalse(self.render()["profile"]["groups"])

    def test_only_existing_groups_claim_saved_messages(self):
        self.render({"profile": self.profile, "reviews": {self.a: self.entry}})
        changed = self.render(settings={"groups": []})
        self.assertFalse(changed["reviews"][self.a]["groups"])
        self.assertEqual(self.render(), changed)

    def test_v6_pairs_and_untrusted_text(self):
        legacy = self.render({"topics": [{"a": self.a, "b": self.b, "topic": "Museum project"}]})
        self.assertIn([0, 1, "Museum project", "agent"], legacy["stratigraphy"]["topics"])
        malicious = "</script><script>window.pwned=1</script>"
        result = self.render({"profile": dict(self.profile, request=malicious),
                              "reviews": {self.a: dict(self.entry, title=malicious)}})
        self.assertEqual(result["reviews"][self.a]["title"], malicious)
        self.assertNotIn(malicious, self.html.read_text(encoding="utf-8"))

    def test_demo_requires_both_sources(self):
        demo = self.work / "demo"
        with redirect_stdout(io.StringIO()):
            autopsy.main(["--demo", "--workdir", str(demo)])
        payload = embedded(demo / "inbox-autopsy-report.html")
        first = payload["reviews"][payload["focus"]]
        self.assertIn("семинар", first["quote"])
        self.assertIn("Игорь Белов", first["links"][0]["quote"])
        data = json.loads((demo / "findings.json").read_text(encoding="utf-8"))
        data["stratigraphy"]["letters"] = [[n, s, "", l] for n, s, _, l in data["stratigraphy"]["letters"]]
        render_dossier.render_html_dossier(data, self.html)
        self.assertFalse(embedded(self.html)["reviews"])
