"""Check offline catalog markup and run the embedded filter on a small DOM fixture."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import quote

from lxml import html

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from case_catalog_ui import PAGE_SIZE, write_catalog


class CaseCatalogUI(unittest.TestCase):
    def setUp(self):
        area = TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.out = Path(area.name)

    def render(self, rows, language="zh"):
        write_catalog(self.out, rows, language)
        return html.fromstring((self.out / "index.html").read_text(encoding="utf-8"))

    def test_evidence_and_levels_are_independent(self):
        path = "原件/太阳 能.pdf"
        (self.out / "原件").mkdir()
        (self.out / path).touch()
        row = dict(title="光伏", event="例赛", track="能源", family="energy", level="national",
                   award="一等奖", country="CN", year="2025", verified=True, eligible=True,
                   kind="fulltext", topics=["电池"], checked_on="2025-09-05", summary="可参考实验设计",
                   matched=["太阳能", "实验"], score=0.35, path=path, page="https://example.org/a?x=1&y=2",
                   proof_url="https://example.org/b")
        doc = self.render([row, dict(row, country="JP", kind="showcase"),
                           dict(row, verified="false"), dict(row, country="", kind="award_list"),
                           dict(row, level="international", eligible=False)])
        entries = doc.xpath("//article")
        self.assertEqual([r.get("data-level") for r in entries],
                         ["cn", "foreign", "cn", "national", "international"])
        self.assertEqual([r.get("data-status") for r in entries],
                         ["verified eligible", "verified", "pending", "verified", "verified"])
        for s in ["中国国奖已核验", "可参考全文", "实验设计", "太阳能", "0.35", "电池", "2025-09-05"]:
            self.assertIn(s, entries[0].text_content())
        self.assertEqual(entries[0].xpath(".//a/@href"), [quote(path), row["page"], row["proof_url"]])
        self.assertIn("作品展示", entries[1].text_content())
        self.assertIn("奖项待核验", entries[2].text_content())
        self.assertIn("获奖名单", entries[3].text_content())
        for record in entries[1:]:
            self.assertNotIn("中国国奖已核验", record.text_content())
            self.assertNotIn("可参考全文", record.text_content())
        self.assertEqual(doc.xpath('//select[@id="event"]/option/@value'), ["", "例赛"])

    def test_empty_and_missing_data(self):
        empty = self.render([], "en")
        self.assertEqual(empty.get("lang"), "en")
        self.assertIn("No records in this library", empty.text_content())
        self.assertFalse(empty.xpath("//article"))
        doc = self.render([{}, {"title": None, "level": "cn", "kind": None, "score": float("nan"),
                                "topics": None, "path": "missing.pdf"}], "en")
        self.assertIn("Untitled material", doc.text_content())
        self.assertIn("No matches", doc.text_content())
        self.assertEqual(doc.xpath("//article/@data-level"), ["unknown", "unknown"])
        self.assertFalse(doc.xpath("//article//a"))

    def test_escaped_content_confined_files_and_hash_policy(self):
        attack = '"><img src=x onerror=alert(1)></script><script>alert(2)</script>'
        (self.out / "active.html").touch()
        bad = ["../a.pdf", "/a.pdf", r"..\a.pdf", "%2e%2e/a.pdf", "active.html", "//example.org/a",
               "javascript:alert(1)", "https://me:pass@example.org/", "data:text/html,x",
               "http://example.org/", "file:///x.pdf", "https://example.org:8080/"]
        doc = self.render([dict(title=attack, year=attack, event=attack, summary=attack, topics=[attack],
                                matched=[attack], page=url, proof_url=url, path=url) for url in bad])
        self.assertEqual(doc.xpath("//article/h2")[0].text_content(), attack)
        self.assertFalse(doc.xpath("//img|//iframe|//a|//base|//link|//*[@src]|//*[@onerror]"))
        policy = doc.xpath('//meta[@http-equiv="Content-Security-Policy"]/@content')[0]
        self.assertIn("default-src 'none'", policy)
        raw, = doc.xpath('//script[@type="application/json"]/text()')
        self.assertNotIn("<", raw)
        rows = json.loads(raw)["rows"]
        self.assertEqual(rows[-1]["title"], attack)
        self.assertFalse(any(k in r for r in rows for k in ("page", "proof_url", "local")))
        for tag in ("script", "style"):
            block, = doc.xpath("//" + tag + "[not(@type)]")
            digest = b64encode(sha256(block.text.encode()).digest()).decode()
            self.assertIn(f"{tag}-src 'sha256-{digest}'", policy)
        self.assertNotIn("innerHTML", doc.xpath("//script[not(@type)]")[0].text)

    def test_large_library_dom_and_private_fields(self):
        rows = [dict(title=f"项目 {i}", kind="award_list", school="Example University",
                     locator=f"第 {i} 页", _terms=["private"], unexpected="sensitive",
                     proof_url="https://example.org/list?a=1&b=2") for i in range(8092)]
        doc = self.render(rows)
        self.assertEqual(len(doc.xpath("//article")), PAGE_SIZE)
        self.assertEqual(len(doc.xpath('//nav[@class="pager"]')), 2)
        raw = doc.xpath('//script[@id="catalog"]')[0].text
        self.assertNotIn("private", raw)
        self.assertNotIn("sensitive", raw)
        last = json.loads(raw)["rows"][-1]
        for field in ("title", "proof_url", "school", "locator"):
            self.assertEqual(last[field], rows[-1][field])

    @unittest.skipUnless(shutil.which("node"), "Node.js is optional")
    def test_filter_and_language_actions(self):
        doc = self.render([dict(title="Café ＡＩ", event="E", year="2025", level="regional", kind="fulltext",
                                verified=True, eligible=True, topics=["机器人"], page="https://example.org/"),
                           dict(title="Café", event="E", year="2024", kind="showcase"),
                           *[dict(title=f"项目 {i}", kind="award_list") for i in range(8089)],
                           dict(title="项目 8089", kind="award_list", school="远山大学")])
        payload = doc.xpath('//script[@id="catalog"]')[0].text
        fixture = """
const assert = require('node:assert/strict');
function node(tag) {
  return {tag, value:'', dataset:{}, children:[], addEventListener(){}, focus(){}, scrollIntoView(){},
          setAttribute(k,v){ this[k]=v; }, append(el){ this.children.push(el); },
          replaceChildren(...c){ this.children=c; }, querySelector(k){ return this[k]; },
          querySelectorAll(k){ return this[k]; }};
}
const ids = Object.fromEntries(['q','count','unmatched','filters','lang','reset','title','catalog','list','results']
  .map(id => [id, node(id)]));
ids.catalog.textContent = raw;
const fields = ['event','year','level','status'].map(id => ({id, value:''}));
const buttons = ['', 'fulltext', 'showcase', 'award_list'].map(value => ({...node('button'),value,b:node('b')}));
const nav = {...node('nav'), b:node('b'), input:node('input'),
             button:[-8092,-1,1,8092].map(delta=>({dataset:{delta}}))};
const document = {documentElement:{lang:'zh'}, getElementById:id=>ids[id],
  createElement:node, querySelectorAll:sel=>({'select':fields,'#kinds button':buttons,'.pager':[nav]})[sel] || []};
"""
        check = """
assert.equal(ids.count.textContent, 8092);
assert.equal(ids.list.children.length, size);
assert.equal(nav.button[0].disabled, true);
nav.button[3].onclick();
assert.equal(current, Math.ceil(8092/size));
assert.equal(ids.list.children.length, 8092 % size);
assert.equal(ids.list.children.at(-1).children[1].textContent, '项目 8089');
nav.input.value = '3';
nav.input.onchange();
assert.equal(current, 3);
nav.button[1].onclick();
assert.equal(current, 2);
buttons[2].onclick();
assert.equal(current, 1);
assert.equal(nav.hidden, true);
assert.equal(ids.count.textContent, 1);
assert.equal(buttons[3].b.textContent, 8090);
buttons[3].onclick();
ids.q.value = '远山大学';
applyFilters();
assert.equal(ids.count.textContent, 1);
assert.equal(ids.list.children[0].children[1].textContent, '项目 8089');
ids.reset.onclick();
ids.q.value = 'cafe ai 机器人';
applyFilters();
assert.equal(ids.count.textContent, 1);
for (const field of fields) {
  field.value = 'other';
  applyFilters();
  assert.equal(ids.unmatched.hidden, false);
  field.value = field.id === 'status' ? 'eligible' : rows[0][field.id];
  applyFilters();
  assert.equal(ids.count.textContent, 1);
}
ids.lang.onclick();
assert.equal(document.documentElement.lang, 'en');
assert.equal(ids.list.children[0].children[0].children[0].textContent, 'Full text');
assert.equal(ids.list.children[0].children.at(-1).children[0].children[0].href, 'https://example.org/');
assert.equal(ids.count.textContent, 1);
ids.reset.onclick();
assert.equal(ids.count.textContent, 8092);
assert.equal(ids.unmatched.hidden, true);
"""
        code = "const raw=" + json.dumps(payload) + ";\n" + fixture + doc.xpath("//script[not(@type)]")[0].text + check
        result = subprocess.run([shutil.which("node")], input=code, capture_output=True,
                                encoding="utf-8", timeout=10)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
