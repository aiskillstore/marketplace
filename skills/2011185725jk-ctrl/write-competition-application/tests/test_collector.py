"""End-to-end discovery contracts with no live requests or confidential inputs."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import collect_materials as collector
import competition_sources as directory
from find_public_images import nasa


class Discovery(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def test_directory(self):
        entries = json.loads(directory.CATALOG.read_text(encoding="utf-8"))
        self.assertEqual(len({entry["name"] for entry in entries}), len(entries))
        for entry in entries:
            self.assertTrue(directory.safe_url(entry["url"]))
            self.assertTrue(entry["languages"])
            self.assertTrue(directory.lookup(entries,entry["name"]))
            for resource in entry["resources"]:
                self.assertIn(resource["kind"],directory.KINDS)
                self.assertTrue(directory.safe_url(resource["url"]))
        self.assertEqual(len(directory.lookup(entries, "挑战杯")), 2)
        self.assertEqual(directory.lookup(entries,"美赛")[0]["family"],"modeling")
        self.assertEqual(directory.lookup(entries,"Ｇマーク")[0]["family"],"design")
        self.assertEqual(directory.lookup(entries,"OBI")[0]["region"],"Brazil")
        self.assertEqual(directory.event_name(directory.lookup(entries,"美赛")[0],"en","美赛"),
                         "Mathematical Contest in Modeling")
        self.assertEqual(directory.event_name(directory.lookup(entries,"G Mark")[0],"ja","G Mark"),"グッドデザイン賞")

    def test_unlisted_is_searchable(self):
        queries = directory.search_hints("Río Claro", "2028", ["es","en"])
        self.assertTrue(any("bases" in r["query"] and "2028" in r["query"] for r in queries))
        self.assertTrue(any("archive" in r["query"] and "2028" not in r["query"] for r in queries))

    def test_offline_import(self):
        source = self.folder/"offline.html"
        source.write_text("""<title>Demo</title>
          <a href="/guides/a.pdf">募集要項</a>
          <a href="javascript:foo()">Rules</a>
          <a href="https://other.example/files.pdf?token=abc">Rules</a>
          <a href="/2023">Vencedores</a>
          <a href="/2024">الفائزون</a>
          <a href="../regulations">Règlement</a>""", encoding="utf-8")
        output = self.folder/"indexed.json"
        with patch("sys.argv",["competition_sources","--saved-html",str(source),
                                "--page","https://contest.example/en/page","--out",str(output)]), \
             patch("competition_sources.inspect_page", side_effect=AssertionError("Offline!")):
            self.assertEqual(directory.main(),0)
        rows = json.loads(output.read_text(encoding="utf-8"))["candidates"]
        self.assertEqual(len(rows),5)
        self.assertEqual(rows[0]["access"],"saved_html")
        self.assertEqual(rows[1]["page"],"https://contest.example/guides/a.pdf")
        self.assertEqual([r["kind"] for r in rows[1:]],["brief","examples","examples","rules"])
        self.assertTrue(all(r["access"]=="link_only" for r in rows[1:]))

    def test_disallow_private_urls(self):
        for url in ("file:///tmp/a","http://foo.example/", "https://user:password@host.example/"):
            self.assertFalse(directory.safe_url(url))
        with patch("competition_sources.socket.getaddrinfo", return_value=[(None,None,None,None,("127.0.0.1",443))]):
            with self.assertRaises(ValueError):
                directory.check_public("https://example.invalid/")

    def test_mixed_success(self):
        private = self.folder/"local.json"
        private.write_text('{"sources":[{"kind":"rules","url":"https://example.org/a","title":"private draft"}]}')
        def fake(q,limit):
            self.assertEqual(q,"public term")
            return [{"kind":"paper","title":"Known source","page":"https://example.org/paper"}]
        def busy(q,limit):
            raise OSError("Busy")
        with patch.dict(collector.PROVIDERS,{"one":fake,"two":busy}):
            rows,errors,runs = collector.collect(["one","two"],["public term"],2,[private])
        self.assertEqual(len(rows),2)
        self.assertEqual(errors[0]["provider"],"two")
        self.assertEqual([r["hits"] for r in runs],[1,0])

    def test_duplicate_assets_and_distinct_events(self):
        a = {"provider":"commons","page":"https://commons.wikimedia.org/wiki/File:example.jpg",
             "kind":"image","asset_url":"https://upload.wikimedia.org/example.jpg?utm_source=test"}
        b = {**a,"page":"https://example.org/image","provider":"openverse",
             "asset_url":"https://upload.wikimedia.org/example.jpg"}
        c = {"kind":"rules","title":"A","page":"https://event.example","access":"directory"}
        rows,dropped = collector.combine([a,b,c,{**c,"title":"B"}])
        self.assertEqual(len(rows),3)
        self.assertEqual(dropped["duplicates"],1)
        self.assertEqual(len(next(r for r in rows if r["kind"]=="image")["origins"]),2)

    def test_doi_aliases(self):
        data = [{"kind":"dataset","page":url} for url in
                ("https://doi.org/10.1111/ABC", "https://dx.doi.org/10.1111/abc?utm_source=browser")]
        self.assertEqual(len(collector.combine(data)[0]),1)

    def test_width_and_relevance(self):
        meta = {"kind":"image","title":"CÁMARA conveyor","page":"https://example.org/a","width":1200}
        rows=[meta,{**meta,"page":"https://example.org/b","description":"sushi"},
              {**meta,"page":"https://example.org/c","width":None}]
        hits,_=collector.combine(rows,require=["camara","CONVEYOR"],exclude=["sushi"],min_width=1100)
        self.assertEqual([r["page"] for r in hits],[meta["page"]])

    def test_safe_viewer(self):
        output=self.folder/"sample.html"
        hidden="private-test-location"
        hits,_=collector.combine([{"kind":"page","page":"javascript:alert(1)"},
            {"kind":"page","page":"https://example.org","title":"</script><img src=x>","local_path":hidden}])
        self.assertEqual(len(hits),1)
        collector.export_html({"created_utc":"2020-01-01","candidates":hits,"errors":[]},output)
        content=output.read_text(encoding="utf-8")
        self.assertNotIn(hidden,content)
        self.assertNotIn("</script><img",content)
        self.assertNotIn("__MATERIALS__",content)

    def test_nasa_unknown_size_and_license(self):
        data={"collection":{"items":[{"data":[{"media_type":"image","nasa_id":"new id","title":"Test"}]}]}}
        hit=nasa(data,800)[0]
        self.assertTrue(hit["page"].endswith("/new%20id"))
        self.assertFalse(hit["license"])
        self.assertIsNone(hit["width"])


if __name__ == "__main__":
    unittest.main()
