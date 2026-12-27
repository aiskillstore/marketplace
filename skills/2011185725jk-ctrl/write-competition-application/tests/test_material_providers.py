"""Offline API fixtures for the international competition material search."""
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import material_providers as sources


class MaterialProviders(unittest.TestCase):
    def lookup(self, provider, kind, fixture, *, query="城市热岛 & urban heat"):
        body = io.BytesIO(json.dumps(fixture).encode("utf-8"))
        with patch.object(sources, "urlopen", return_value=body) as request:
            rows = sources.PROVIDERS[provider](query, 3)
        request.assert_called_once()
        url = urlsplit(request.call_args.args[0].full_url)
        self.assertEqual(url.scheme, "https")
        self.assertGreater(request.call_args.kwargs["timeout"], 0)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["kind"], kind)
        self.assertEqual(row["review"], "pending")
        for field in ("title", "page", "author", "year", "license", "description"):
            self.assertIsInstance(row[field], str)
        return row, parse_qs(url.query)

    def test_papers_preserve_doi_and_do_not_imply_reuse(self):
        paper = {"DOI": "10.1234/report#1", "title": ["Heat &amp; climate"],
                 "author": [{"given": "J.", "family": "Lee"}, {"name": "Research Group"}],
                 "published": {"date-parts": [[2024, 8]]},
                 "license": [{"URL": "https://example.org/text-mining-only"}]}
        row, query = self.lookup("crossref", "paper", {"message": {"items": [paper]}})
        self.assertEqual(query["query.bibliographic"], ["城市热岛 & urban heat"])
        self.assertEqual(row["page"], "https://doi.org/10.1234/report%231")
        self.assertEqual(row["title"], "Heat & climate")
        self.assertEqual(row["year"], "2024")
        self.assertEqual(row["author"], "J. Lee, Research Group")
        self.assertEqual(row["license"], "")

    def test_datasets_filter_type_and_preserve_rights(self):
        data = [{"attributes": {"types": {"resourceTypeGeneral": "Software"}}},
                {"id": "10.1234/record", "attributes": {
                    "types": {"resourceTypeGeneral": "Dataset"}, "titles": [{"title": "Winter heat"}],
                    "rightsList": [{"rightsUri": "https://example.org/terms"}],
                    "publicationYear": 2022, "descriptions": [{"description": "<p>City data</p>"}]}}]
        row, query = self.lookup("datacite", "dataset", {"data": data})
        self.assertEqual(query["resource-type-id"], ["dataset"])
        self.assertEqual(query["sort"], ["relevance"])
        self.assertEqual(row["description"], "City data")
        self.assertEqual(row["license"], "https://example.org/terms")
        self.assertEqual(row["page"], "https://doi.org/10.1234/record")

    def test_code_only_public_contest_related_non_forks(self):
        entry = {"full_name": "team/project", "owner": {"login": "team"},
                 "license": {"spdx_id": "NOASSERTION"}, "topics": ["hackathon"]}
        items = [dict(entry, topics=[]), dict(entry, private=True), dict(entry, fork=True), entry]
        row, _ = self.lookup("github", "code", {"items": items})
        self.assertEqual(row["page"], "https://github.com/team/project")
        self.assertEqual(row["license"], "")

    def test_dataset_versions_do_not_crowd_out_relevant_sources(self):
        titles = ["archive", "heat A", "heat A", "heat B"]
        data = [{"id": f"10.1234/{i}", "attributes": {
            "types": {"resourceTypeGeneral": "Dataset"}, "titles": [{"title": title}]}}
            for i, title in enumerate(titles)]
        with patch.object(sources, "_fetch", return_value={"data": data}):
            found = sources.datacite("heat", 2)
            self.assertEqual([r["title"] for r in found], ["heat A", "heat B"])
            all_rows = sources.datacite("heat", 4)
            self.assertEqual(len({r["page"] for r in all_rows}), 4)

    def test_archive_only_texts(self):
        docs = [{"mediatype": "movies", "identifier": "video"},
                {"mediatype": "texts", "identifier": "study", "creator": ["City", "Council"]}]
        row, query = self.lookup("archive", "archive", {"response": {"docs": docs}})
        self.assertIn("mediatype:texts", query["q"][0])
        self.assertEqual(row["page"], "https://archive.org/details/study")
        self.assertEqual(row["author"], "City, Council")

    def test_explicit_limits_and_errors(self):
        for fn in sources.PROVIDERS.values():
            with self.assertRaises(ValueError):
                fn("  ", 1)
            with self.assertRaises(ValueError):
                fn("test", 101)
            with patch.object(sources, "urlopen", return_value=io.BytesIO(b"{}")):
                with self.assertRaises(ValueError):
                    fn("test", 1)
        with patch.object(sources, "MAX_BYTES", 5), patch.object(
            sources, "urlopen", return_value=io.BytesIO(b'{"items":[]}')
        ):
            with self.assertRaises(ValueError):
                sources.github("test", 1)


if __name__ == "__main__":
    unittest.main()
