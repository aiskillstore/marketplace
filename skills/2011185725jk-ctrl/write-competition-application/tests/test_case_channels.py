"""Offline title-search fixtures. No repository or linked file is contacted."""
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import case_channels as channels


def records(*items):
    return json.dumps({"hits": {"hits": items}}).encode()


def feed(*entries):
    return ('<feed xmlns="http://www.w3.org/2005/Atom">' + "".join(entries) + '</feed>').encode()


def entry(rid, url):
    return (f'<entry><id>http://arxiv.org/abs/{rid}</id><title>Urban\n Heat</title>'
            f'<link type="application/pdf" href="{url}"/></entry>')


def europe(*rows):
    return json.dumps({"resultList": {"result": rows}}).encode()


def listing(*keys):
    entries = "".join(f"<Contents><Key>{k}</Key></Contents>" for k in keys)
    return ('<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">'
            + entries + '</ListBucketResult>').encode()


PMC = {"title": "Urban Heat", "pmcid": "PMC99", "isOpenAccess": "Y", "hasPDF": "Y", "inEPMC": "Y"}


class CaseChannels(unittest.TestCase):
    def setUp(self):
        for target, name in ((channels, "fetch_bytes"), (channels.time, "sleep")):
            stub = patch.object(target, name)
            setattr(self, name, stub.start())
            self.addCleanup(stub.stop)
        guard = patch.dict(channels._NEXT, clear=True)
        guard.start()
        self.addCleanup(guard.stop)

    def lookup(self, provider, data, query="urban heat", limit=5):
        self.fetch_bytes.return_value = (data, "https://example.org/")
        return channels.search(provider, query, limit)

    def request(self, host):
        self.fetch_bytes.assert_called_once()
        (url, allowed), kwargs = self.fetch_bytes.call_args
        self.assertEqual(allowed, {host})
        self.assertEqual((urlsplit(url).scheme, urlsplit(url).netloc), ("https", host))
        self.assertLessEqual(kwargs["max_bytes"], 4_000_000)
        return parse_qs(urlsplit(url).query)

    def test_zenodo_public_metadata_only(self):
        paper = {"id": 457, "metadata": {"title": "城市热岛 & Urban Heat", "access_right": "open"},
                 "links": {"html": "https://example.org/untrusted"},
                 "files": [{"key": "报告 1.pdf"}, {"key": "data.zip"}]}
        rows = self.lookup("zenodo", records(paper, paper), "城市热岛 & Urban", 25)
        params = self.request("zenodo.org")
        self.assertEqual(params["q"], ['title:"城市热岛 & Urban"'])
        self.assertEqual(params["size"], ["25"])
        self.assertEqual(len(rows), 1)
        page = "https://zenodo.org/records/457"
        self.assertEqual(rows[0], {"title": "城市热岛 & Urban Heat", "provider": "zenodo",
                                   "page": page, "url": page + "/files/%E6%8A%A5%E5%91%8A%201.pdf"})

    def test_zenodo_restrictions_and_non_paper_files(self):
        paper = {"id": 34, "metadata": {"title": "Urban heat", "access_right": "open"},
                 "files": [{"key": "paper.pdf"}]}
        unsafe = ["../a.pdf", "x%2Fy.pdf", "/a.pdf", "a?token=b.pdf", "file:c.pdf",
                  r"c:\docs\report.pdf", "image.jpg", "a.pdf.exe", ".hidden.pdf"]
        bad = [dict(paper, access={"files": "restricted"}), dict(paper, status="draft"),
               dict(paper, is_published=False), dict(paper, id="../123"), dict(paper, id=True),
               dict(paper, files=[{"key": k} for k in unsafe])]
        bad += [dict(paper, metadata=meta) for meta in (
            {"title": "Urban Heat"}, {"title": "Ocean", "access_right": "open"},
            {"title": "Urban Heat", "access_right": "embargoed"},
            {"title": "Urban Heat", "access_right": "open", "resource_type": {"type": "dataset"}},
            {"title": "Urban Heat /home/private/report.pdf", "access_right": "open"})]
        self.assertEqual(self.lookup("zenodo", records(*bad)), [])

    def test_zenodo_entries_and_result_cap(self):
        item = {"id": "42", "metadata": {"title": "Urban–Heat"}, "access": {"files": "public"},
                "files": {"entries": {"a": {"key": "a.PDF"}, "b": {"key": "b.pdf"}}}}
        rows = self.lookup("zenodo", records(item), limit=1)
        self.assertEqual([unquote(r["url"]) for r in rows], ["https://zenodo.org/records/42/files/a.PDF"])

    def test_arxiv_match_identifier_version_and_host(self):
        n = "2201.12345v2"
        links = ["https://arxiv.org.attacker.example/pdf/" + n, "file:///a.pdf",
                 "https://arxiv.org/pdf/2201.12345v1", f"https://arxiv.org/pdf/{n}?token=secret"]
        data = feed(*(entry(n, url) for url in links), entry(n, "http://arxiv.org/pdf/" + n),
                    entry("math.GT/0304015v1", "https://arxiv.org/pdf/math.GT/0304015v1.pdf"))
        rows = self.lookup("arxiv", data)
        self.assertEqual(self.request("export.arxiv.org")["search_query"], ['ti:"urban heat"'])
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0], {"provider": "arxiv", "title": "Urban Heat",
                                   "page": f"https://arxiv.org/abs/{n}", "url": f"https://arxiv.org/pdf/{n}"})
        self.assertEqual(rows[1]["url"], "https://arxiv.org/pdf/math.GT/0304015v1.pdf")

    def test_local_inputs_never_reach_apis(self):
        for bad in ("", " ", "!!!", "file:///a", r"C:\secret.docx", "/etc/test",
                    "%2Fhome%2Ftest", "../some.pdf", "https://example.com/file", "token=x", "a"*513):
            with self.assertRaises(ValueError):
                channels.search("zenodo", bad)
        for provider, limit in (("unlisted", 5), ("arxiv", 0), ("zenodo", 26), ("arxiv", True)):
            with self.assertRaises(ValueError):
                channels.search(provider, "urban", limit)
        self.fetch_bytes.assert_not_called()

    def test_europepmc_uses_only_listed_oa_articles(self):
        bad = [dict(PMC, **{flag: "N"}) for flag in ("isOpenAccess", "hasPDF", "inEPMC")]
        bad.extend([dict(PMC, pmcid="../PMC99"), dict(PMC, pmcid="PPR12"), dict(PMC, title="Other")])
        keys = ["PMC99.1/PMC99.1-supplement.pdf", "PMC99.2/PMC99.4.pdf", "PMC98.1/PMC98.1.pdf",
                "PMC99.2/PMC99.2.pdf?token=foo", "PMC99.2/PMC99.2.pdf"]
        self.fetch_bytes.side_effect = [(europe(*bad, PMC, PMC), ""), (listing(*keys), "")]
        rows = channels.search("europepmc", "urban heat")
        bucket = "pmc-oa-opendata.s3.amazonaws.com"
        self.assertEqual(rows, [{"title": "Urban Heat", "provider": "europepmc",
                                "url": f"https://{bucket}/PMC99.2/PMC99.2.pdf",
                                "page": "https://pmc.ncbi.nlm.nih.gov/articles/PMC99/"}])
        query, inventory = self.fetch_bytes.call_args_list
        self.assertEqual(query.args[1], {"www.ebi.ac.uk"})
        self.assertEqual(parse_qs(urlsplit(query.args[0]).query)["query"],
                         ['TITLE:"urban heat" AND OPEN_ACCESS:Y AND HAS_PDF:Y AND IN_EPMC:Y'])
        self.assertEqual(inventory.args[1], {bucket})
        self.assertEqual(parse_qs(urlsplit(inventory.args[0]).query)["prefix"], ["PMC99."])

    def test_europepmc_no_guessed_file_or_unbounded_lookups(self):
        self.fetch_bytes.side_effect = [(europe(PMC, dict(PMC, pmcid="PMC100")), ""),
                                        (listing("PMC99.1/PMC99.1.xml"), "")]
        self.assertEqual(channels.search("europepmc", "urban heat", 1), [])
        self.assertEqual(self.fetch_bytes.call_count, 2)
        self.fetch_bytes.side_effect = [(europe(PMC), ""), (b"<error/>", "")]
        with self.assertRaises(ValueError):
            channels.search("europepmc", "urban heat")

    def test_discovery_keeps_all_providers_related(self):
        from case_library import discover_rows, metadata
        paper = {"id": 37, "metadata": {"title": "Urban heat", "access_right": "open"},
                 "files": [{"key": "paper.pdf"}]}
        self.fetch_bytes.side_effect = [
            (records(paper), ""), (feed(entry("2102.10003", "https://arxiv.org/pdf/2102.10003")), ""),
            (europe(PMC), ""), (listing("PMC99.2/PMC99.2.pdf"), ""),
        ]
        errors = []
        config = {"searches": [{"providers": list(channels.PROVIDERS), "public_query": "urban heat",
                                "event": "Test", "family": "science", "verified": True, "kind": "fulltext"}]}
        rows = list(discover_rows(config, False, errors))
        self.assertEqual(errors, [])
        self.assertEqual([row["provider"] for row in rows], list(channels.PROVIDERS))
        for row in rows:
            self.assertEqual(row["kind"], "related")
            self.assertFalse(row.get("verified"))
            self.assertFalse(metadata(row)["eligible"])
            self.assertIn(urlsplit(row["url"]).hostname, channels.DOWNLOAD_HOSTS[row["provider"]])

    def test_errors_are_distinct_from_no_match(self):
        for source, data in (("zenodo", b"null"), ("zenodo", b"{"), ("zenodo", b'{"hits":{}}'),
                             ("europepmc", b"{}"),
                             ("arxiv", b"<html/>"), ("arxiv", b"bad XML"),
                             ("arxiv", b"<!DOCTYPE feed>" + feed()),
                             ("arxiv", feed("<entry><title>Error</title></entry>"))):
            with self.assertRaises(ValueError):
                self.lookup(source, data)
        self.fetch_bytes.side_effect = OSError("HTTP 429")
        with self.assertRaisesRegex(OSError, "429"):
            channels.search("zenodo", "test")

    def test_rate_limits_are_independent(self):
        with patch.object(channels.time, "monotonic", return_value=42):
            for source, data in (("zenodo", records()), ("arxiv", feed())):
                self.assertEqual(self.lookup(source, data), [])
            self.sleep.assert_not_called()
            for source, data, minimum in (("zenodo", records(), 2), ("arxiv", feed(), 3)):
                self.lookup(source, data)
                self.assertGreaterEqual(self.sleep.call_args.args[0], minimum)


if __name__ == "__main__":
    unittest.main()
